import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { net, shell } from 'electron'
import sqlite3 from 'sqlite3'
import {
  EXPLORE_ASSET_TIMEOUT_MS,
  EXPLORE_CACHE_DIR_NAME,
  EXPLORE_CONSENT_FILE,
  EXPLORE_DB_ENTRY_NAME,
  EXPLORE_DIR_NAME,
  EXPLORE_DOWNLOAD_TIMEOUT_MS,
  EXPLORE_LOGO_ALLOWED_HOSTS,
  EXPLORE_MAX_ARCHIVE_BYTES,
  EXPLORE_MAX_DB_BYTES,
  EXPLORE_MAX_LOCATIONS,
  EXPLORE_MAX_LOGO_BYTES,
  EXPLORE_MAX_META_BYTES,
  EXPLORE_MAX_PAGE,
  EXPLORE_MAX_TILE_BYTES,
  EXPLORE_METADATA_TIMEOUT_MS,
  EXPLORE_OBJECT_BASE,
  EXPLORE_OSM_TILE_URL,
  EXPLORE_RECHECK_SECS,
  EXPLORE_REQUIRED_SCHEMA,
  EXPLORE_SOURCE_ENV,
  EXPLORE_USER_AGENT,
} from '../../constants/explore'
import type {
  AtmKind,
  AtmPage,
  AtmQuery,
  AtmSummary,
  BuyProvider,
  ExploreAction,
  ExploreBounds,
  ExploreContact,
  ExploreCoord,
  ExploreInstalled,
  ExploreLocation,
  ExploreNet,
  ExplorePlace,
  ExploreRemoteMeta,
  ExploreRowKind,
  ExploreStatus,
  ExploreSyncError,
  MapTileResult,
  MerchantDetail,
  MerchantKind,
  MerchantPage,
  MerchantQuery,
  MerchantSummary,
  PaymentMethod,
  ProviderOffer,
} from '../../types/Explore'
import type { Network } from '../../types/Network'
import { dataPath } from '../../utils/dataPath'
import {
  bboxFromRadius,
  boundsCenter,
  buyDashUrl,
  detectImageMime,
  directionsUrl,
  equalBytes,
  exploreNetOf,
  exploreObjectUrls,
  ftsExpression,
  haversineKm,
  isValidBounds,
  isValidCoord,
  isValidTileCoord,
  parseExploreSourceUrl,
  parseFirebaseMetadata,
  telUrl,
  websiteUrl,
} from '../../utils/exploreDirectory'
import { Logger } from '../../utils/logger'
import { computeFileMd5, extractExploreDatabase, WinZipAesError } from '../../utils/winzipAes'

const log = new Logger('explore')

const STAGED_EXTS = ['db.new', 'db.new-journal', 'db.new-wal', 'db.new-shm'] as const

interface CheckedState {
  at: number | null
  error: ExploreSyncError | null
}

function nowSecs(): number {
  return Math.floor(Date.now() / 1000)
}

function optText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function addressLines(row: Record<string, unknown>, cols: readonly string[]): string[] {
  const out: string[] = []
  for (const col of cols) {
    const text = optText(row[col])
    if (!text) continue
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (trimmed.length > 0) out.push(trimmed)
    }
  }
  return out
}

function rowCoord(row: Record<string, unknown>): ExploreCoord | null {
  const lat = row.latitude
  const lon = row.longitude
  if (typeof lat !== 'number' || typeof lon !== 'number') return null
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (lat === 0 && lon === 0) return null
  return { lat, lon }
}

function checkPage(offset: number, limit: number): number {
  if (!Number.isInteger(limit) || limit <= 0 || !Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
    throw new Error('A page needs 1 to 50 rows.')
  }
  return Math.min(limit, EXPLORE_MAX_PAGE)
}

function checkRadius(radius: number | null): number | null {
  if (radius == null) return null
  if (!Number.isFinite(radius) || radius < 1 || radius > 500) {
    throw new Error('A radius is 1 to 500 km.')
  }
  return radius
}

function checkMerchantId(id: string): void {
  if (typeof id !== 'string' || id.length === 0 || id.length > 128 || /[\u0000-\u001f\u007f]/.test(id)) {
    throw new Error('A merchant id is 1 to 128 characters.')
  }
}

function isAllowedLogoUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim())
    const allowed = EXPLORE_LOGO_ALLOWED_HOSTS.some(
      (h) =>
        url.protocol === h.scheme &&
        url.hostname === h.host &&
        url.port === '' &&
        url.pathname.startsWith(h.pathPrefix),
    )
    return allowed ? url : null
  } catch {
    return null
  }
}

function writeFileAtomic(targetPath: string, data: Uint8Array): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(tmpPath, data)
    fs.renameSync(tmpPath, targetPath)
  } catch (err) {
    try { fs.rmSync(tmpPath, { force: true }) } catch { /* ignore */ }
    throw err
  }
}

function removeFileQuiet(targetPath: string): void {
  try {
    fs.rmSync(targetPath, { force: true })
  } catch {
    // ignore missing or locked cleanup files
  }
}

function openSqlite(filePath: string, mode: number): Promise<sqlite3.Database> {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(filePath, mode, (err) => {
      if (err) reject(err)
      else resolve(db)
    })
  })
}

function closeSqlite(db: sqlite3.Database): Promise<void> {
  return new Promise((resolve) => {
    db.close((err) => {
      if (err) log.warn('sqlite close error:', err)
      resolve()
    })
  })
}

function dbGet<T>(db: sqlite3.Database, sql: string, params: Record<string, unknown> | unknown[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err)
      else resolve(row as T | undefined)
    })
  })
}

function dbAll<T>(db: sqlite3.Database, sql: string, params: Record<string, unknown> | unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err)
      else resolve((rows ?? []) as T[])
    })
  })
}

function dbExec(db: sqlite3.Database, sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err)
      else resolve()
    })
  })
}

const LOGO_SQL = "EXISTS (SELECT 1 FROM merchant x WHERE x.merchantId = m.merchantId AND x.logoLocation IS NOT NULL AND x.logoLocation <> '')"
const DISCOUNT_SQL = 'COALESCE((SELECT MAX(g.savingsPercentage) FROM gift_card_providers g WHERE g.merchantId = m.merchantId AND g.active = 1), m.savingsPercentage, 0)'

function d2Sql(table: string): string {
  return `((${table}.latitude - $lat) * (${table}.latitude - $lat) + MIN(ABS(${table}.longitude - $lon), 360.0 - ABS(${table}.longitude - $lon)) * $k * MIN(ABS(${table}.longitude - $lon), 360.0 - ABS(${table}.longitude - $lon)) * $k)`
}

interface SqlBuilder {
  clauses: string[]
  params: Record<string, unknown>
}

function createSqlBuilder(at: ExploreCoord | null): SqlBuilder {
  const anchor = at ?? { lat: 0, lon: 0 }
  const k = Math.max(0.01, Math.cos((anchor.lat * Math.PI) / 180))
  return {
    clauses: [],
    params: {
      $lat: anchor.lat,
      $lon: anchor.lon,
      $k: k,
    },
  }
}

function addBoundsClause(sql: SqlBuilder, table: string, b: ExploreBounds): void {
  if (b.west <= b.east) {
    sql.clauses.push(
      `${table}.latitude BETWEEN $s AND $n AND ${table}.longitude BETWEEN $w AND $e AND (${table}.latitude <> 0 OR ${table}.longitude <> 0)`,
    )
  } else {
    sql.clauses.push(
      `${table}.latitude BETWEEN $s AND $n AND (${table}.longitude >= $w OR ${table}.longitude <= $e) AND (${table}.latitude <> 0 OR ${table}.longitude <> 0)`,
    )
  }
  sql.params.$s = b.south
  sql.params.$n = b.north
  sql.params.$w = b.west
  sql.params.$e = b.east
}

function filterParamsForSql(sqlText: string, params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(params)) {
    if (sqlText.includes(key)) {
      out[key] = value
    }
  }
  return out
}

function mapLocationRow(row: Record<string, unknown>, at: ExploreCoord | null): ExploreLocation | null {
  const coord = rowCoord(row)
  if (!coord) return null
  return {
    id: Number(row.id),
    address: addressLines(row, ['address1', 'address2', 'address3']),
    city: optText(row.city),
    territory: optText(row.territory),
    coord,
    distanceKm: at ? haversineKm(at, coord) : null,
    phone: optText(row.phone),
  }
}

function mapSummaryRow(row: Record<string, unknown>, at: ExploreCoord | null): MerchantSummary {
  const physical = Number(row.physical ?? 0)
  const online = Number(row.online ?? 0)
  let kind: MerchantKind = 'physical'
  if (online > 0 && physical > 0) kind = 'both'
  else if (online > 0) kind = 'online'
  const payment: PaymentMethod = row.paymentMethod === 'dash' ? 'dash' : 'giftCard'
  const rawDiscount = typeof row.discount === 'number' ? row.discount : 0
  return {
    merchantId: String(row.merchantId ?? ''),
    rowId: Number(row.id),
    name: String(row.name ?? '').trim().replace(/,+$/, ''),
    kind,
    payment,
    discountBps: Math.max(0, Math.min(10_000, Math.round(rawDiscount))),
    locations: Math.max(0, Math.round(physical)),
    nearest: physical > 0 ? mapLocationRow(row, at) : null,
    hasLogo: Boolean(row.has_logo),
  }
}

function mapAtmRow(row: Record<string, unknown>, at: ExploreCoord | null): AtmSummary | null {
  const coord = rowCoord(row)
  if (!coord) return null
  let kind: AtmKind = 'buy'
  if (row.type === 'Buy and Sell') kind = 'buyAndSell'
  else if (row.type === 'Sell Only') kind = 'sell'
  const lines = addressLines(row, ['address1', 'address2'])
  if (lines.length > 1 && /^[A-Za-z ]+$/.test(lines[lines.length - 1])) {
    lines.pop()
  }
  return {
    id: Number(row.id),
    name: String(row.name ?? '').trim(),
    manufacturer: optText(row.manufacturer),
    kind,
    address: lines,
    city: optText(row.city),
    territory: optText(row.territory),
    postcode: optText(row.postcode),
    coord,
    distanceKm: at ? haversineKm(at, coord) : null,
    phone: optText(row.phone),
    hasWebsite: optText(row.website) != null,
  }
}

async function fetchBufferWithLimit(
  url: string,
  maxBytes: number,
  timeoutMs: number,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: Buffer }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await net.fetch(url, {
      signal: controller.signal,
      redirect: 'error',
      headers: {
        'User-Agent': EXPLORE_USER_AGENT,
        ...headers,
      },
    })
    if (response.status !== 200) {
      return { status: response.status, body: Buffer.alloc(0) }
    }
    const contentLength = Number(response.headers.get('content-length') ?? '')
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new WinZipAesError('tooLarge', 'Remote response exceeds maximum allowed size.')
    }
    const arrayBuf = await response.arrayBuffer()
    if (arrayBuf.byteLength > maxBytes) {
      throw new WinZipAesError('tooLarge', 'Remote response exceeds maximum allowed size.')
    }
    return { status: 200, body: Buffer.from(arrayBuf) }
  } finally {
    clearTimeout(timer)
  }
}

async function validateAndPrepareDb(stagedPath: string): Promise<{ merchants: number; atms: number }> {
  const db = await openSqlite(stagedPath, sqlite3.OPEN_READWRITE)
  try {
    await dbExec(db, 'PRAGMA trusted_schema = OFF;')
    const modeRow = await dbGet<{ journal_mode?: string }>(db, 'PRAGMA journal_mode = DELETE')
    if (modeRow?.journal_mode?.toLowerCase() !== 'delete') {
      throw new WinZipAesError('corrupt', 'Could not leave WAL mode on directory database.')
    }
    const checkRow = await dbGet<{ quick_check?: string }>(db, 'PRAGMA quick_check')
    if (checkRow?.quick_check !== 'ok') {
      throw new WinZipAesError('corrupt', 'Directory database failed SQLite quick_check.')
    }
    for (const [table, columns] of EXPLORE_REQUIRED_SCHEMA) {
      const info = await dbAll<{ name: string }>(db, `SELECT name FROM pragma_table_info('${table}')`)
      const have = new Set(info.map((r) => r.name))
      for (const col of columns) {
        if (!have.has(col)) {
          throw new WinZipAesError('schema', `Directory database missing ${table}.${col}.`)
        }
      }
    }
    await dbExec(
      db,
      `CREATE INDEX IF NOT EXISTS dw_merchant_brand ON merchant (merchantId, active);
       CREATE INDEX IF NOT EXISTS dw_gift_card_brand ON gift_card_providers (merchantId);`,
    )
    const mRow = await dbGet<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM merchant WHERE active = 1')
    const aRow = await dbGet<{ c: number }>(db, 'SELECT COUNT(*) AS c FROM atm WHERE active = 1')
    await dbGet(db, "SELECT COUNT(*) AS c FROM merchant_fts WHERE merchant_fts MATCH 'a*'")
    return {
      merchants: Number(mRow?.c ?? 0),
      atms: Number(aRow?.c ?? 0),
    }
  } finally {
    await closeSqlite(db)
  }
}

export class ExploreDirectoryService {
  private readonly exploreDir: string
  private readonly logoCacheDir: string
  private readonly tileCacheDir: string
  private readonly dbs = new Map<ExploreNet, sqlite3.Database>()
  private readonly checked = new Map<ExploreNet, CheckedState>()
  private readonly inflightSync = new Map<ExploreNet, Promise<ExploreStatus>>()
  private readonly inflightTiles = new Map<string, Promise<MapTileResult | null>>()
  private readonly inflightLogos = new Map<string, Promise<string | null>>()

  constructor() {
    this.exploreDir = dataPath(EXPLORE_DIR_NAME)
    this.logoCacheDir = dataPath(EXPLORE_CACHE_DIR_NAME, 'logos')
    this.tileCacheDir = dataPath(EXPLORE_CACHE_DIR_NAME, 'tiles')
  }

  private consentPath(): string {
    return path.join(this.exploreDir, EXPLORE_CONSENT_FILE)
  }

  private dbPath(netName: ExploreNet, ext = 'db'): string {
    return path.join(this.exploreDir, `${netName}.${ext}`)
  }

  private sourceBase(): string {
    return process.env[EXPLORE_SOURCE_ENV] ?? EXPLORE_OBJECT_BASE
  }

  private sourceHost(): string {
    try {
      return parseExploreSourceUrl(this.sourceBase()).hostname
    } catch {
      return ''
    }
  }

  isConsented(): boolean {
    try {
      return fs.existsSync(this.consentPath())
    } catch {
      return false
    }
  }

  private readInstalled(netName: ExploreNet): ExploreInstalled | null {
    const jsonPath = this.dbPath(netName, 'json')
    const filePath = this.dbPath(netName, 'db')
    if (!fs.existsSync(jsonPath) || !fs.existsSync(filePath)) return null
    try {
      const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as Partial<ExploreInstalled>
      if (
        typeof raw.timestamp === 'number' &&
        typeof raw.syncedAt === 'number' &&
        typeof raw.merchants === 'number' &&
        typeof raw.atms === 'number' &&
        typeof raw.bytes === 'number'
      ) {
        return raw as ExploreInstalled
      }
      return null
    } catch {
      return null
    }
  }

  getStatus(network: Network): ExploreStatus {
    const netName = exploreNetOf(network)
    const c = this.checked.get(netName)
    return {
      consented: this.isConsented(),
      installed: this.readInstalled(netName),
      directory: netName,
      sourceHost: this.sourceHost(),
      checkedAt: c?.at ?? null,
      lastError: c?.error ?? null,
    }
  }

  private async closeDbHandle(netName: ExploreNet): Promise<void> {
    const existing = this.dbs.get(netName)
    if (!existing) return
    this.dbs.delete(netName)
    await closeSqlite(existing)
  }

  private async getReadOnlyDb(netName: ExploreNet): Promise<sqlite3.Database | null> {
    const existing = this.dbs.get(netName)
    if (existing) return existing
    if (!this.readInstalled(netName)) return null
    const db = await openSqlite(this.dbPath(netName, 'db'), sqlite3.OPEN_READONLY)
    try {
      await dbExec(db, 'PRAGMA trusted_schema = OFF; PRAGMA query_only = ON;')
      this.dbs.set(netName, db)
      return db
    } catch (err) {
      await closeSqlite(db)
      throw err
    }
  }

  async setConsent(agreed: boolean, network: Network): Promise<ExploreStatus> {
    if (agreed) {
      fs.mkdirSync(this.exploreDir, { recursive: true })
      writeFileAtomic(
        this.consentPath(),
        Buffer.from(JSON.stringify({ agreed: true, updatedAt: nowSecs() }), 'utf8'),
      )
    } else {
      for (const netName of ['mainnet', 'testnet'] as const) {
        const inflight = this.inflightSync.get(netName)
        if (inflight) {
          await inflight.catch(() => {})
        }
        await this.closeDbHandle(netName)
        for (const ext of ['json', 'db', 'download', ...STAGED_EXTS]) {
          removeFileQuiet(this.dbPath(netName, ext))
        }
      }
      removeFileQuiet(this.consentPath())
      try {
        fs.rmSync(this.logoCacheDir, { recursive: true, force: true })
      } catch {
        // ignore cleanup errors
      }
      this.checked.clear()
    }
    return this.getStatus(network)
  }

  async syncDirectory(network: Network, force = false): Promise<ExploreStatus> {
    if (!this.isConsented()) {
      throw new Error('The directory download was not agreed to.')
    }
    const netName = exploreNetOf(network)
    const active = this.inflightSync.get(netName)
    if (active) return active

    const run = this.runSync(netName, force)
      .then(() => this.getStatus(network))
      .finally(() => {
        this.inflightSync.delete(netName)
      })
    this.inflightSync.set(netName, run)
    return run
  }

  private async runSync(netName: ExploreNet, force: boolean): Promise<void> {
    const installed = this.readInstalled(netName)
    const prevCheck = this.checked.get(netName)
    const isRecent =
      prevCheck?.at != null &&
      prevCheck.error == null &&
      nowSecs() - prevCheck.at < EXPLORE_RECHECK_SECS

    if (isRecent && !force && installed != null) {
      return
    }

    let baseUrl: string
    try {
      baseUrl = parseExploreSourceUrl(this.sourceBase()).toString()
    } catch {
      this.checked.set(netName, { at: nowSecs(), error: 'badMetadata' })
      return
    }

    const { metadataUrl, mediaUrl } = exploreObjectUrls(netName, baseUrl)
    const archivePath = this.dbPath(netName, 'download')
    const stagedPath = this.dbPath(netName, 'db.new')

    try {
      let metaRes: { status: number; body: Buffer }
      try {
        metaRes = await fetchBufferWithLimit(metadataUrl, EXPLORE_MAX_META_BYTES, EXPLORE_METADATA_TIMEOUT_MS)
      } catch (err) {
        if (err instanceof WinZipAesError) {
          this.checked.set(netName, { at: nowSecs(), error: err.code })
          return
        }
        this.checked.set(netName, { at: nowSecs(), error: 'offline' })
        return
      }
      if (metaRes.status !== 200) {
        this.checked.set(netName, { at: nowSecs(), error: 'refused' })
        return
      }
      const parsedMeta = parseFirebaseMetadata(metaRes.body)
      if (!parsedMeta.ok) {
        this.checked.set(netName, { at: nowSecs(), error: parsedMeta.error })
        return
      }
      const meta: ExploreRemoteMeta = parsedMeta.meta
      if (installed && installed.timestamp >= meta.timestamp) {
        this.checked.set(netName, { at: nowSecs(), error: null })
        return
      }

      fs.mkdirSync(this.exploreDir, { recursive: true })
      const downloadError = await this.downloadArchive(mediaUrl, archivePath, meta)
      if (downloadError) {
        this.checked.set(netName, { at: nowSecs(), error: downloadError })
        return
      }

      await this.installArchive(netName, archivePath, stagedPath, meta)
      this.checked.set(netName, { at: nowSecs(), error: null })
    } catch (err) {
      const code: ExploreSyncError = err instanceof WinZipAesError ? err.code : 'storage'
      log.warn(`sync failed (${netName}):`, err)
      this.checked.set(netName, { at: nowSecs(), error: code })
    } finally {
      removeFileQuiet(archivePath)
      for (const ext of STAGED_EXTS) {
        removeFileQuiet(this.dbPath(netName, ext))
      }
    }
  }

  private async downloadArchive(
    mediaUrl: string,
    archivePath: string,
    meta: ExploreRemoteMeta,
  ): Promise<ExploreSyncError | null> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), EXPLORE_DOWNLOAD_TIMEOUT_MS)
    try {
      const response = await net.fetch(mediaUrl, {
        signal: controller.signal,
        redirect: 'error',
        headers: { 'User-Agent': EXPLORE_USER_AGENT },
      })
      if (response.status !== 200) {
        return 'refused'
      }
      const contentLength = Number(response.headers.get('content-length') ?? '')
      if (Number.isFinite(contentLength) && contentLength > meta.size) {
        return 'tooLarge'
      }
      removeFileQuiet(archivePath)
      const arrayBuf = await response.arrayBuffer()
      if (arrayBuf.byteLength > EXPLORE_MAX_ARCHIVE_BYTES || arrayBuf.byteLength > meta.size) {
        return 'tooLarge'
      }
      if (arrayBuf.byteLength < meta.size) {
        return 'truncated'
      }
      fs.writeFileSync(archivePath, Buffer.from(arrayBuf))
      return null
    } catch {
      removeFileQuiet(archivePath)
      return 'offline'
    } finally {
      clearTimeout(timer)
    }
  }

  private async installArchive(
    netName: ExploreNet,
    archivePath: string,
    stagedPath: string,
    meta: ExploreRemoteMeta,
  ): Promise<void> {
    if (meta.md5) {
      const actualMd5 = await computeFileMd5(archivePath)
      if (!equalBytes(actualMd5, meta.md5)) {
        throw new WinZipAesError('corrupt', 'Archive MD5 mismatch.')
      }
    }
    const dbBytes = extractExploreDatabase(
      archivePath,
      meta.checksum,
      meta.timestamp,
      EXPLORE_DB_ENTRY_NAME,
      EXPLORE_MAX_DB_BYTES,
    )
    for (const ext of STAGED_EXTS) {
      removeFileQuiet(this.dbPath(netName, ext))
    }
    fs.writeFileSync(stagedPath, dbBytes)
    const { merchants, atms } = await validateAndPrepareDb(stagedPath)
    const stats = fs.statSync(stagedPath)

    await this.closeDbHandle(netName)
    fs.renameSync(stagedPath, this.dbPath(netName, 'db'))
    const info: ExploreInstalled = {
      timestamp: meta.timestamp,
      syncedAt: nowSecs(),
      merchants,
      atms,
      bytes: stats.size,
    }
    writeFileAtomic(this.dbPath(netName, 'json'), Buffer.from(JSON.stringify(info), 'utf8'))
  }

  async queryMerchants(network: Network, q: MerchantQuery): Promise<MerchantPage> {
    const netName = exploreNetOf(network)
    const limit = checkPage(q.offset, q.limit)
    if (q.at && !isValidCoord(q.at)) throw new Error('A coordinate is out of range.')
    const radius = checkRadius(q.radiusKm)
    if (q.bounds && !isValidBounds(q.bounds)) throw new Error('Map bounds are out of range.')

    const db = await this.getReadOnlyDb(netName)
    if (!db) {
      throw new Error('The merchant directory is not downloaded.')
    }

    const activeBounds = q.scope === 'online' ? null : q.bounds
    const anchor = activeBounds ? boundsCenter(activeBounds) : q.at
    const sql = createSqlBuilder(anchor)
    sql.clauses.push("m.active = 1 AND m.merchantId IS NOT NULL AND m.merchantId <> '' AND m.redeemType IS NOT 'url'")

    if (q.scope === 'online') {
      sql.clauses.push("m.type IN ('online', 'both')")
    } else if (q.scope === 'nearby') {
      sql.clauses.push("m.type IN ('physical', 'both')")
      if (activeBounds) {
        addBoundsClause(sql, 'm', activeBounds)
      } else {
        if (!q.at) throw new Error('Nearby needs a location.')
        addBoundsClause(sql, 'm', bboxFromRadius(q.at, radius ?? 32))
      }
    } else if (activeBounds) {
      sql.clauses.push("m.type IN ('physical', 'both')")
      addBoundsClause(sql, 'm', activeBounds)
    }

    if (q.payment === 'dash') {
      sql.clauses.push("m.paymentMethod = 'dash'")
    } else if (q.payment === 'giftCard') {
      sql.clauses.push("m.paymentMethod IS NOT 'dash'")
    }

    const territory = optText(q.territory)
    if (territory) {
      sql.clauses.push('m.territory = $territory')
      sql.params.$territory = territory
    }

    const fts = ftsExpression(q.text)
    let hasSearch = false
    if (fts) {
      sql.clauses.push('m.id IN (SELECT docid FROM merchant_fts WHERE merchant_fts MATCH $fts)')
      sql.params.$fts = fts
      hasSearch = true
    } else if (q.text.trim().length > 0) {
      return { items: [], total: 0, offset: q.offset }
    }

    const perLocation = hasSearch && (q.scope === 'nearby' || activeBounds != null)
    const d2 = d2Sql('m')
    let order = 'm.name COLLATE NOCASE'
    if (q.sort === 'distance' && anchor) order = 'd2, m.name COLLATE NOCASE'
    else if (q.sort === 'discount') order = 'discount DESC, m.name COLLATE NOCASE'
    if (perLocation && anchor && q.sort !== 'distance') order += ', d2'
    order += ', m.merchantId'
    if (perLocation) order += ', m.id'

    const filter = sql.clauses.join(' AND ')
    const listSql = perLocation
      ? `SELECT m.merchantId, m.name, m.type, m.paymentMethod, m.id, m.address1, m.address2, m.address3, m.city, m.territory,
                m.latitude, m.longitude, m.phone, ${DISCOUNT_SQL} AS discount,
                CASE WHEN m.type = 'online' THEN 1e18 ELSE ${d2} END AS d2,
                ${LOGO_SQL} AS has_logo,
                CASE WHEN m.type <> 'online' THEN 1 ELSE 0 END AS physical,
                CASE WHEN m.type <> 'physical' THEN 1 ELSE 0 END AS online
         FROM merchant m WHERE ${filter}
         ORDER BY ${order} LIMIT ${limit} OFFSET ${q.offset}`
      : `SELECT m.merchantId, m.name, m.type, m.paymentMethod, m.id, m.address1, m.address2, m.address3, m.city, m.territory,
                m.latitude, m.longitude, m.phone, ${DISCOUNT_SQL} AS discount, COUNT(*) AS n,
                MIN(CASE WHEN m.type = 'online' THEN 1e18 ELSE ${d2} END) AS d2,
                ${LOGO_SQL} AS has_logo,
                SUM(m.type <> 'online') AS physical, SUM(m.type <> 'physical') AS online
         FROM merchant m WHERE ${filter}
         GROUP BY m.merchantId ORDER BY ${order} LIMIT ${limit} OFFSET ${q.offset}`

    const countSql = perLocation
      ? `SELECT COUNT(*) AS total FROM merchant m WHERE ${filter}`
      : `SELECT COUNT(DISTINCT m.merchantId) AS total FROM merchant m WHERE ${filter}`

    const rows = await dbAll<Record<string, unknown>>(db, listSql, filterParamsForSql(listSql, sql.params))
    const totalRow = await dbGet<{ total: number }>(db, countSql, filterParamsForSql(countSql, sql.params))

    return {
      items: rows.map((r) => mapSummaryRow(r, q.at)),
      total: Number(totalRow?.total ?? 0),
      offset: q.offset,
    }
  }

  async getMerchantDetail(
    network: Network,
    merchantId: string,
    at: ExploreCoord | null = null,
  ): Promise<MerchantDetail | null> {
    checkMerchantId(merchantId)
    if (at && !isValidCoord(at)) throw new Error('A coordinate is out of range.')

    const db = await this.getReadOnlyDb(exploreNetOf(network))
    if (!db) {
      throw new Error('The merchant directory is not downloaded.')
    }

    const sql = createSqlBuilder(at)
    sql.params.$id = merchantId
    const d2 = d2Sql('m')

    const brandSql = `SELECT m.merchantId, m.name, m.type, m.paymentMethod, m.id, m.address1, m.address2, m.address3, m.city, m.territory,
                             m.latitude, m.longitude, m.phone, ${DISCOUNT_SQL} AS discount, COUNT(*) AS n,
                             MIN(CASE WHEN m.type = 'online' THEN 1e18 ELSE ${d2} END) AS d2,
                             ${LOGO_SQL} AS has_logo,
                             SUM(m.type <> 'online') AS physical, SUM(m.type <> 'physical') AS online
                      FROM merchant m WHERE m.active = 1 AND m.merchantId = $id GROUP BY m.merchantId`
    const brandRow = await dbGet<Record<string, unknown>>(db, brandSql, sql.params)
    if (!brandRow) return null

    const linksRow = await dbGet<Record<string, unknown>>(
      db,
      `SELECT website, phone FROM merchant WHERE active = 1 AND merchantId = $id
       ORDER BY (website IS NULL OR website = ''), id LIMIT 1`,
      { $id: merchantId },
    )
    const providerRows = await dbAll<Record<string, unknown>>(
      db,
      `SELECT provider, savingsPercentage, denominationsType FROM gift_card_providers
       WHERE active = 1 AND merchantId = $id ORDER BY savingsPercentage DESC, provider`,
      { $id: merchantId },
    )
    const locationsSql = `SELECT m.id, m.address1, m.address2, m.address3, m.city, m.territory, m.latitude, m.longitude, m.phone, ${d2} AS d2
                          FROM merchant m WHERE m.active = 1 AND m.merchantId = $id AND m.type <> 'online'
                          ORDER BY ${at ? 'd2, m.id' : 'm.territory, m.city, m.id'} LIMIT ${EXPLORE_MAX_LOCATIONS}`
    const locationRows = await dbAll<Record<string, unknown>>(db, locationsSql, sql.params)

    const providers: ProviderOffer[] = providerRows.map((r) => ({
      provider: String(r.provider ?? ''),
      discountBps: Math.max(0, Math.min(10_000, Math.round(Number(r.savingsPercentage ?? 0)))),
      denominations: String(r.denominationsType ?? ''),
    }))

    return {
      summary: mapSummaryRow(brandRow, at),
      website: optText(linksRow?.website),
      phone: optText(linksRow?.phone),
      providers,
      locations: locationRows
        .map((r) => mapLocationRow(r, at))
        .filter((l): l is ExploreLocation => l != null),
    }
  }

  async queryAtms(network: Network, q: AtmQuery): Promise<AtmPage> {
    const limit = checkPage(q.offset, q.limit)
    if (q.at && !isValidCoord(q.at)) throw new Error('A coordinate is out of range.')
    const radius = checkRadius(q.radiusKm)
    if (q.bounds && !isValidBounds(q.bounds)) throw new Error('Map bounds are out of range.')

    const db = await this.getReadOnlyDb(exploreNetOf(network))
    if (!db) {
      throw new Error('The merchant directory is not downloaded.')
    }

    const anchor = q.bounds ? boundsCenter(q.bounds) : q.at
    const sql = createSqlBuilder(anchor)
    sql.clauses.push('a.active = 1 AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL')

    if (q.filter === 'buy') {
      sql.clauses.push("a.type IN ('Buy Only', 'Buy and Sell')")
    } else if (q.filter === 'sell') {
      sql.clauses.push("a.type IN ('Sell Only', 'Buy and Sell')")
    }

    if (q.bounds) {
      addBoundsClause(sql, 'a', q.bounds)
    } else if (q.at && radius != null) {
      addBoundsClause(sql, 'a', bboxFromRadius(q.at, radius))
    }

    const fts = ftsExpression(q.text)
    if (fts) {
      sql.clauses.push('a.id IN (SELECT docid FROM atm_fts WHERE atm_fts MATCH $fts)')
      sql.params.$fts = fts
    } else if (q.text.trim().length > 0) {
      return { items: [], total: 0, offset: q.offset }
    }

    const d2 = d2Sql('a')
    const order = q.sort === 'distance' && anchor
      ? 'd2, a.name COLLATE NOCASE, a.id'
      : 'a.name COLLATE NOCASE, a.id'
    const filter = sql.clauses.join(' AND ')

    const listSql = `SELECT a.id, a.name, a.manufacturer, a.type, a.address1, a.address2, a.city, a.territory, a.postcode,
                            a.latitude, a.longitude, a.phone, a.website, ${d2} AS d2
                     FROM atm a WHERE ${filter} ORDER BY ${order} LIMIT ${limit} OFFSET ${q.offset}`
    const countSql = `SELECT COUNT(*) AS total FROM atm a WHERE ${filter}`

    const rows = await dbAll<Record<string, unknown>>(db, listSql, filterParamsForSql(listSql, sql.params))
    const totalRow = await dbGet<{ total: number }>(db, countSql, filterParamsForSql(countSql, sql.params))

    return {
      items: rows
        .map((r) => mapAtmRow(r, q.at))
        .filter((a): a is AtmSummary => a != null),
      total: Number(totalRow?.total ?? 0),
      offset: q.offset,
    }
  }

  async queryPlaces(network: Network, text: string): Promise<ExplorePlace[]> {
    const trimmed = text.trim()
    if (trimmed.length < 2 || trimmed.length > 64) return []

    const db = await this.getReadOnlyDb(exploreNetOf(network))
    if (!db) return []

    const escaped = trimmed.replace(/[%_]/g, '')
    const isCode = /^[A-Za-z0-9 ]+$/.test(trimmed) && /\d/.test(trimmed)
    const sql = isCode
      ? `SELECT city, territory, AVG(latitude) AS lat, AVG(longitude) AS lon, COUNT(*) AS n FROM atm
         WHERE active = 1 AND city IS NOT NULL AND city <> '' AND latitude IS NOT NULL
           AND (postcode = $q COLLATE NOCASE OR address1 LIKE '%' || $q || '%')
         GROUP BY city COLLATE NOCASE, territory ORDER BY n DESC LIMIT 5`
      : `SELECT city, territory, AVG(latitude) AS lat, AVG(longitude) AS lon, COUNT(*) AS n FROM (
           SELECT city, territory, latitude, longitude FROM merchant
           WHERE active = 1 AND type <> 'online' AND city LIKE $q || '%' AND latitude IS NOT NULL
           UNION ALL
           SELECT city, territory, latitude, longitude FROM atm
           WHERE active = 1 AND city LIKE $q || '%' AND latitude IS NOT NULL)
         WHERE city IS NOT NULL AND city <> ''
         GROUP BY city COLLATE NOCASE, territory ORDER BY n DESC LIMIT 8`

    const rows = await dbAll<{ city: string; territory: string | null; lat: number; lon: number }>(db, sql, { $q: escaped })
    return rows
      .filter((r) => typeof r.lat === 'number' && typeof r.lon === 'number' && Number.isFinite(r.lat) && Number.isFinite(r.lon))
      .map((r) => {
        const city = r.city.trim()
        const territory = optText(r.territory)
        const label = territory && territory.toLowerCase() !== city.toLowerCase()
          ? `${city}, ${territory}`
          : city
        return { label, coord: { lat: r.lat, lon: r.lon } }
      })
  }

  private async getContact(
    netName: ExploreNet,
    kind: ExploreRowKind,
    id: number,
  ): Promise<ExploreContact | null> {
    if (!Number.isInteger(id) || id <= 0) return null
    const db = await this.getReadOnlyDb(netName)
    if (!db) {
      throw new Error('The merchant directory is not downloaded.')
    }
    const sql = kind === 'merchant'
      ? `SELECT name,
                COALESCE(NULLIF(TRIM(website), ''), (SELECT x.website FROM merchant x WHERE x.merchantId = merchant.merchantId AND x.active = 1 AND TRIM(x.website) <> '' LIMIT 1)) AS website,
                CASE WHEN type = 'online' THEN COALESCE(NULLIF(TRIM(phone), ''), (SELECT x.phone FROM merchant x WHERE x.merchantId = merchant.merchantId AND x.active = 1 AND x.type <> 'physical' AND TRIM(x.phone) <> '' ORDER BY (x.website IS NULL OR x.website = ''), x.id LIMIT 1)) ELSE phone END AS phone,
                latitude, longitude, address1, address2, address3, city, territory, type
         FROM merchant WHERE id = $id AND active = 1`
      : `SELECT name, website, phone, latitude, longitude, address1, address2, NULL AS address3, city, territory, type
         FROM atm WHERE id = $id AND active = 1`

    const row = await dbGet<Record<string, unknown>>(db, sql, { $id: id })
    if (!row) return null
    const online = row.type === 'online'
    const address = addressLines(row, ['address1', 'address2', 'address3'])
    const city = optText(row.city)
    const territory = optText(row.territory)
    if (city) address.push(city)
    if (territory) address.push(territory)
    return {
      name: String(row.name ?? ''),
      website: optText(row.website),
      phone: optText(row.phone),
      coord: online ? null : rowCoord(row),
      address,
    }
  }

  async openExploreAction(
    network: Network,
    kind: ExploreRowKind,
    id: number,
    action: ExploreAction,
  ): Promise<void> {
    const contact = await this.getContact(exploreNetOf(network), kind, id)
    if (!contact) {
      throw new Error('No such place in the directory.')
    }
    let url: string | null = null
    if (action === 'website') {
      url = contact.website ? websiteUrl(contact.website) : null
    } else if (action === 'call') {
      url = contact.phone ? telUrl(contact.phone) : null
    } else if (action === 'directions') {
      url = contact.coord ? directionsUrl(contact.coord, contact.name) : null
    }
    if (!url) {
      throw new Error('The directory lists no such detail for this place.')
    }
    await shell.openExternal(url)
  }

  async openBuyDashProvider(provider: BuyProvider, network: Network): Promise<void> {
    const url = buyDashUrl(provider, network)
    if (!url) {
      throw new Error('The faucet gives test Dash on testnet only.')
    }
    await shell.openExternal(url)
  }

  async fetchExploreLogo(network: Network, merchantId: string): Promise<string | null> {
    checkMerchantId(merchantId)
    if (!this.isConsented()) return null

    const cacheKey = crypto.createHash('sha256').update(merchantId).digest('hex')
    const inflight = this.inflightLogos.get(cacheKey)
    if (inflight) return inflight

    const task = this.loadLogo(exploreNetOf(network), merchantId, cacheKey)
      .finally(() => {
        this.inflightLogos.delete(cacheKey)
      })
    this.inflightLogos.set(cacheKey, task)
    return task
  }

  private async loadLogo(netName: ExploreNet, merchantId: string, cacheKey: string): Promise<string | null> {
    const cacheFile = path.join(this.logoCacheDir, cacheKey)
    if (fs.existsSync(cacheFile)) {
      try {
        const cached = fs.readFileSync(cacheFile)
        const mime = detectImageMime(cached)
        if (mime) {
          return `data:${mime};base64,${cached.toString('base64')}`
        }
      } catch {
        // fall through to refetch
      }
    }

    const db = await this.getReadOnlyDb(netName)
    if (!db) return null
    const row = await dbGet<{ logoLocation?: string }>(
      db,
      "SELECT logoLocation FROM merchant WHERE merchantId = $id AND logoLocation IS NOT NULL AND logoLocation <> '' LIMIT 1",
      { $id: merchantId },
    )
    const rawUrl = optText(row?.logoLocation)
    if (!rawUrl) return null
    const allowedUrl = isAllowedLogoUrl(rawUrl)
    if (!allowedUrl) return null

    try {
      const res = await fetchBufferWithLimit(allowedUrl.toString(), EXPLORE_MAX_LOGO_BYTES, EXPLORE_ASSET_TIMEOUT_MS)
      if (res.status !== 200 || res.body.length === 0) return null
      const mime = detectImageMime(res.body)
      if (!mime) return null
      writeFileAtomic(cacheFile, res.body)
      return `data:${mime};base64,${res.body.toString('base64')}`
    } catch {
      return null
    }
  }

  async fetchMapTile(z: number, x: number, y: number): Promise<MapTileResult | null> {
    if (!isValidTileCoord(z, x, y)) {
      throw new Error('Invalid map tile coordinates.')
    }
    const key = `${z}_${x}_${y}`
    const inflight = this.inflightTiles.get(key)
    if (inflight) return inflight

    const task = this.loadMapTile(z, x, y, key)
      .finally(() => {
        this.inflightTiles.delete(key)
      })
    this.inflightTiles.set(key, task)
    return task
  }

  private async loadMapTile(z: number, x: number, y: number, key: string): Promise<MapTileResult | null> {
    const cacheFile = path.join(this.tileCacheDir, `${key}.png`)
    if (fs.existsSync(cacheFile)) {
      try {
        const cached = fs.readFileSync(cacheFile)
        const mime = detectImageMime(cached)
        if (mime) {
          return {
            dataUrl: `data:${mime};base64,${cached.toString('base64')}`,
            cached: true,
          }
        }
      } catch {
        // fall through to network fetch
      }
    }

    const tileUrl = `${EXPLORE_OSM_TILE_URL}/${z}/${x}/${y}.png`
    try {
      const res = await fetchBufferWithLimit(tileUrl, EXPLORE_MAX_TILE_BYTES, EXPLORE_ASSET_TIMEOUT_MS)
      if (res.status !== 200 || res.body.length === 0) return null
      const mime = detectImageMime(res.body)
      if (!mime) return null
      writeFileAtomic(cacheFile, res.body)
      return {
        dataUrl: `data:${mime};base64,${res.body.toString('base64')}`,
        cached: false,
      }
    } catch {
      return null
    }
  }

  async shutdown(): Promise<void> {
    for (const netName of [...this.dbs.keys()]) {
      await this.closeDbHandle(netName)
    }
  }
}
