import {randomBytes} from 'node:crypto'
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import {dialog, shell} from 'electron'
import type {Knex} from 'knex'
import sqlite3 from 'sqlite3'
import {
  BACKUP_APP_TABLES,
  BACKUP_FOLDER_NAME,
  BACKUP_KEEP_MAX,
  BACKUP_KEEP_MIN,
  BACKUP_TEMP_MAX_AGE_MS,
  BACKUP_USER_TEMP_TAG,
  DWBACKUP_EXTENSION,
  DWBACKUP_MAX_FILE_BYTES,
  EXPORT_USER_TEMP_TAG,
} from '../../constants/backup'
import {AddressDAO} from '../../database/AddressDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {Preferences} from '../../preferences'
import {
  AutomaticBackupEntry,
  BackupFileInspection,
  BackupPolicy,
  BackupResult,
  CoreExportFormat,
  CoreExportResult,
  CoreImportOptions,
  CoreImportResult,
  DwBackupAddressLabel,
  DwBackupAppTable,
  RestoreBackupResult,
} from '../../types/Backup'
import {Network} from '../../types/Network'
import {
  buildDashCoreDescriptorsExport,
  buildDashCoreDumpWallet,
  detectWalletFileKind,
  parseCoreWalletRecords,
  parseDumpWallet,
  parseImportDescriptorsJson,
  readBdbPairs,
} from '../../utils/dashCoreCompat'
import {dataPath} from '../../utils/dataPath'
import {
  automaticBackupFileName,
  decryptDwBackup,
  DwBackupError,
  encryptDwBackup,
  inspectDwBackupBytes,
  parseAutomaticBackupFileName,
  selectBackupsToPrune,
  sortBackupsNewestFirst,
  userExportFileName,
  validateDwBackupStream,
} from '../../utils/dwBackup'
import {Logger} from '../../utils/logger'
import {requireWallet} from '../../utils/requireWallet'
import {WalletCredentialsService} from './WalletCredentialsService'
import {WalletService} from './WalletService'

const log = new Logger('backups')

function makeTempPath(targetPath: string, tag: string): string {
  const dir = path.dirname(targetPath)
  const suffix = randomBytes(8).toString('hex')
  return path.join(dir, `.${tag}.tmp-${process.pid}-${suffix}`)
}

function writeAndSyncTemp(tmpPath: string, data: Uint8Array): void {
  const fd = openSync(tmpPath, 'w', 0o600)
  try {
    writeFileSync(fd, data)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}

export function atomicWriteFile(targetPath: string, data: Uint8Array, tag: string): string {
  const dir = path.dirname(targetPath)
  mkdirSync(dir, {recursive: true})
  const tmpPath = makeTempPath(targetPath, tag)
  try {
    writeAndSyncTemp(tmpPath, data)
    renameSync(tmpPath, targetPath)
    return targetPath
  } catch (err) {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath)
    } catch {
      // Leave temp cleanup error masked by the primary write error.
    }
    throw err
  }
}

function uniqueIncompletePath(targetPath: string): string {
  const base = `${targetPath}.incomplete`
  if (!existsSync(base)) return base
  for (let i = 1; i < 1000; i++) {
    const candidate = `${base}-${i}`
    if (!existsSync(candidate)) return candidate
  }
  return `${base}-${Date.now()}`
}

async function readSqliteWalletPairs(filePath: string): Promise<Array<[Uint8Array, Uint8Array]>> {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(filePath, sqlite3.OPEN_READONLY, openErr => {
      if (openErr) {
        reject(new DwBackupError('corrupt', `Cannot open SQLite wallet.dat: ${openErr.message}`))
        return
      }
      db.all('SELECT key, value FROM main', (queryErr, rows: Array<{key: Buffer; value: Buffer}>) => {
        db.close(() => {
          if (queryErr) {
            reject(new DwBackupError('corrupt', `Cannot read wallet.dat main table: ${queryErr.message}`))
            return
          }
          resolve(rows.map(r => [new Uint8Array(r.key), new Uint8Array(r.value)]))
        })
      })
    })
  })
}

export class BackupService {
  private knex: Knex
  private walletDAO: WalletDAO
  private addressDAO: AddressDAO
  private walletCredentialsService: WalletCredentialsService
  private walletService: WalletService
  private preferences: Preferences
  private appVersion: string

  constructor(
    knex: Knex,
    walletDAO: WalletDAO,
    addressDAO: AddressDAO,
    walletCredentialsService: WalletCredentialsService,
    walletService: WalletService,
    preferences: Preferences,
    appVersion = '1.1.0',
  ) {
    this.knex = knex
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.walletCredentialsService = walletCredentialsService
    this.walletService = walletService
    this.preferences = preferences
    this.appVersion = appVersion
  }

  getBackupDirectory(): string {
    return dataPath(BACKUP_FOLDER_NAME)
  }

  private ensureBackupDirectory(): string {
    const dir = this.getBackupDirectory()
    mkdirSync(dir, {recursive: true, mode: 0o700})
    return dir
  }

  async cleanupExportStagingFiles(): Promise<void> {
    const tracked = [...this.preferences.backup.exportStagingPaths]
    if (tracked.length === 0) return
    const remaining: string[] = []
    for (const filePath of tracked) {
      if (!existsSync(filePath)) continue
      try {
        unlinkSync(filePath)
        log.info(`removed leftover export staging file: ${filePath}`)
      } catch (err) {
        log.warn(`failed to remove export staging file ${filePath}:`, err)
        remaining.push(filePath)
      }
    }
    if (remaining.length !== tracked.length) {
      this.preferences.backup.exportStagingPaths = remaining
      await this.preferences.update()
    }
  }

  private async recordExportStaging(tmpPath: string): Promise<void> {
    if (!this.preferences.backup.exportStagingPaths.includes(tmpPath)) {
      this.preferences.backup.exportStagingPaths = [...this.preferences.backup.exportStagingPaths, tmpPath]
      await this.preferences.update()
    }
  }

  private async clearExportStaging(tmpPath: string): Promise<void> {
    const next = this.preferences.backup.exportStagingPaths.filter(p => p !== tmpPath)
    if (next.length !== this.preferences.backup.exportStagingPaths.length) {
      this.preferences.backup.exportStagingPaths = next
      await this.preferences.update()
    }
  }

  private async collectWalletMetadata(walletId: string): Promise<{
    addressLabels: DwBackupAddressLabel[]
    appTables: DwBackupAppTable[]
  }> {
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const allAddresses = [...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])]
    const addressLabels: DwBackupAddressLabel[] = allAddresses
      .filter(a => a.label != null && a.label.trim() !== '')
      .map(a => ({address: a.address, label: a.label!}))

    const appTables: DwBackupAppTable[] = []
    for (const table of BACKUP_APP_TABLES) {
      const exists = await this.knex.schema.hasTable(table)
      if (!exists) continue
      const rows = await this.knex(table).select('*').where('wallet_id', walletId)
      if (rows.length > 0) {
        appTables.push({table, rows})
      }
    }

    return {addressLabels, appTables}
  }

  private async restoreWalletMetadata(
    walletId: string,
    addressLabels: DwBackupAddressLabel[],
    appTables: DwBackupAppTable[],
  ): Promise<{restoredTables: number; restoredRows: number}> {
    let restoredTables = 0
    let restoredRows = 0

    for (const entry of addressLabels) {
      const updated = await this.knex('addresses')
        .where({wallet_id: walletId, address: entry.address})
        .update({label: entry.label})
      if (updated > 0) restoredRows += updated
    }
    if (addressLabels.length > 0) restoredTables += 1

    const allowedTables = new Set<string>(BACKUP_APP_TABLES)
    for (const item of appTables) {
      if (!allowedTables.has(item.table) || item.rows.length === 0) continue
      const exists = await this.knex.schema.hasTable(item.table)
      if (!exists) continue
      const sanitizedRows = item.rows.map(row => ({...row, wallet_id: walletId}))
      await this.knex(item.table).insert(sanitizedRows).onConflict().ignore()
      restoredTables += 1
      restoredRows += sanitizedRows.length
    }

    return {restoredTables, restoredRows}
  }

  async createWalletBackup(
    walletId: string,
    password: string,
    targetPath?: string,
  ): Promise<BackupResult | null> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const mnemonic = await this.walletCredentialsService.exportMnemonic(walletId, password)
    const {addressLabels, appTables} = await this.collectWalletMetadata(walletId)

    let outputPath = targetPath
    if (!outputPath) {
      const defaultName = userExportFileName(wallet.label ?? walletId, new Date(), DWBACKUP_EXTENSION)
      const saveResult = await dialog.showSaveDialog({
        title: 'Save Encrypted Wallet Backup',
        defaultPath: path.join(this.ensureBackupDirectory(), defaultName),
        filters: [{name: 'Dash Wallet Backup', extensions: ['dwbackup']}],
      })
      if (saveResult.canceled || !saveResult.filePath) {
        return null
      }
      outputPath = saveResult.filePath
    }

    const createdAt = Math.floor(Date.now() / 1000)
    const bytes = encryptDwBackup({
      walletId: wallet.walletId,
      network: wallet.network,
      name: wallet.label,
      mnemonic,
      addressLabels,
      appTables,
      automatic: false,
      createdAt,
      appVersion: this.appVersion,
      passphrase: password,
    })

    atomicWriteFile(outputPath, bytes, BACKUP_USER_TEMP_TAG)

    if (this.preferences.backup.failures.some(f => f.walletId === walletId)) {
      await this.runAutomaticBackup(walletId, password).catch(err =>
        log.warn(`follow-up automatic backup failed for ${walletId}:`, err),
      )
    }

    return {
      path: outputPath,
      walletId: wallet.walletId,
      network: wallet.network,
      createdAt,
      sizeBytes: bytes.byteLength,
    }
  }

  async inspectWalletFile(filePath?: string): Promise<BackupFileInspection | null> {
    let targetPath = filePath
    if (!targetPath) {
      const openResult = await dialog.showOpenDialog({
        title: 'Select Wallet or Backup File',
        properties: ['openFile'],
        filters: [
          {name: 'Wallet & Backup Files', extensions: ['dwbackup', 'dat', 'txt', 'json']},
          {name: 'All Files', extensions: ['*']},
        ],
      })
      if (openResult.canceled || openResult.filePaths.length === 0) {
        return null
      }
      targetPath = openResult.filePaths[0]
    }

    const stat = statSync(targetPath)
    if (!stat.isFile()) {
      throw new DwBackupError('invalid_argument', 'Selected path is not a regular file')
    }
    if (stat.size > DWBACKUP_MAX_FILE_BYTES) {
      throw new DwBackupError('corrupt', 'File exceeds maximum supported size')
    }

    const bytes = readFileSync(targetPath)
    const kind = detectWalletFileKind(bytes)

    const base: BackupFileInspection = {
      path: targetPath,
      kind,
      network: null,
      walletCount: 0,
      walletIds: [],
      createdAt: null,
      automatic: false,
      encrypted: null,
      appVersion: null,
      keyCount: null,
      hasHd: null,
      error: null,
    }

    try {
      if (kind === 'dwBackup') {
        const container = inspectDwBackupBytes(bytes)
        return {
          ...base,
          network: container.header.network,
          walletCount: container.header.wallet_ids.length,
          walletIds: container.header.wallet_ids,
          createdAt: container.header.created_at,
          automatic: container.header.automatic,
          encrypted: true,
          appVersion: container.header.app_version,
        }
      }
      if (kind === 'dumpWallet') {
        const dump = parseDumpWallet(bytes.toString('utf8'))
        const firstAddr = dump.keys[0]?.address ?? ''
        const network: Network | null = firstAddr.startsWith('X')
          ? 'mainnet'
          : firstAddr.startsWith('y')
            ? 'testnet'
            : null
        return {
          ...base,
          network,
          walletCount: 1,
          encrypted: false,
          keyCount: dump.keys.length,
          hasHd: dump.hd !== null,
        }
      }
      if (kind === 'importDescriptorsJson') {
        const parsed = parseImportDescriptorsJson(bytes.toString('utf8'))
        return {
          ...base,
          network: parsed.network,
          walletCount: 1,
          encrypted: false,
          hasHd: true,
        }
      }
      if (kind === 'walletDatBdb') {
        const parsed = parseCoreWalletRecords(readBdbPairs(bytes))
        return {
          ...base,
          network: parsed.network,
          walletCount: 1,
          encrypted: parsed.encrypted,
          keyCount: parsed.keysCount,
          hasHd: parsed.hasHd,
        }
      }
      if (kind === 'walletDatSqlite') {
        const pairs = await readSqliteWalletPairs(targetPath)
        const parsed = parseCoreWalletRecords(pairs)
        return {
          ...base,
          network: parsed.network,
          walletCount: 1,
          encrypted: parsed.encrypted,
          keyCount: parsed.keysCount,
          hasHd: parsed.hasHd,
        }
      }
    } catch (err) {
      return {
        ...base,
        error: err instanceof Error ? err.message : String(err),
      }
    }

    return base
  }

  async restoreWalletBackup(
    filePath: string,
    passphrase: string,
    expectedNetwork?: Network,
  ): Promise<RestoreBackupResult> {
    const stat = statSync(filePath)
    if (!stat.isFile() || stat.size > DWBACKUP_MAX_FILE_BYTES) {
      throw new DwBackupError('corrupt', 'Invalid backup file')
    }
    const bytes = readFileSync(filePath)
    const decrypted = decryptDwBackup(bytes, passphrase, expectedNetwork)

    const existing = await this.walletDAO.getWalletById(decrypted.walletId)
    if (existing != null) {
      throw new DwBackupError(
        'already_exists',
        `Wallet ${decrypted.walletId} already exists on this device`,
      )
    }

    const createdWalletId = await this.walletService.createWallet(
      decrypted.mnemonic,
      decrypted.network,
      passphrase,
      {walletId: decrypted.walletId, label: decrypted.payload.name},
    )

    try {
      const {restoredTables, restoredRows} = await this.restoreWalletMetadata(
        createdWalletId,
        decrypted.payload.address_labels,
        decrypted.payload.app_tables,
      )
      await this.runAutomaticBackup(createdWalletId, passphrase).catch(err =>
        log.warn(`automatic backup after restore failed for ${createdWalletId}:`, err),
      )
      return {
        walletIds: [createdWalletId],
        restoredTables,
        restoredRows,
        network: decrypted.network,
      }
    } catch (err) {
      await this.walletDAO.deleteWallet(createdWalletId).catch(rollbackErr =>
        log.error(`failed to roll back restored wallet ${createdWalletId}:`, rollbackErr),
      )
      throw err
    }
  }

  listAutomaticBackups(walletId?: string): AutomaticBackupEntry[] {
    const dir = this.getBackupDirectory()
    if (!existsSync(dir)) return []

    const entries: AutomaticBackupEntry[] = []
    for (const fileName of readdirSync(dir)) {
      const parsedName = parseAutomaticBackupFileName(fileName)
      if (!parsedName) continue
      if (walletId && parsedName.walletId !== walletId) continue
      const fullPath = path.join(dir, fileName)
      let st
      try {
        st = lstatSync(fullPath)
      } catch {
        continue
      }
      if (!st.isFile() || st.size > DWBACKUP_MAX_FILE_BYTES) continue
      let header
      try {
        header = validateDwBackupStream(readFileSync(fullPath), parsedName.walletId)
      } catch {
        continue
      }
      if (!header || !header.automatic) continue
      entries.push({
        path: fullPath,
        fileName,
        walletId: parsedName.walletId,
        network: header.network,
        createdAt: header.created_at,
        sizeBytes: st.size,
        automatic: header.automatic,
      })
    }

    return sortBackupsNewestFirst(entries)
  }

  getBackupPolicy(): BackupPolicy {
    return {
      keep: this.preferences.backup.keep,
      failures: this.preferences.backup.failures.map(f => ({...f})),
      directory: this.getBackupDirectory(),
    }
  }

  async setBackupPolicy(keep: number): Promise<BackupPolicy> {
    if (!Number.isInteger(keep) || keep < BACKUP_KEEP_MIN || keep > BACKUP_KEEP_MAX) {
      throw new DwBackupError(
        'invalid_argument',
        `Retention count must be between ${BACKUP_KEEP_MIN} and ${BACKUP_KEEP_MAX}`,
      )
    }
    this.preferences.backup.keep = keep
    if (keep === 0) {
      this.preferences.backup.failures = []
    }
    await this.preferences.update()
    return this.getBackupPolicy()
  }

  async openBackupsFolder(): Promise<string> {
    const dir = this.ensureBackupDirectory()
    const error = await shell.openPath(dir)
    if (error) {
      throw new Error(`Could not open backups folder: ${error}`)
    }
    return dir
  }

  private async recordBackupFailure(walletId: string, reason: string): Promise<void> {
    const failedAt = Math.floor(Date.now() / 1000)
    const others = this.preferences.backup.failures.filter(f => f.walletId !== walletId)
    this.preferences.backup.failures = [...others, {walletId, failedAt, reason}]
    await this.preferences.update()
  }

  private async clearBackupFailure(walletId: string): Promise<void> {
    const next = this.preferences.backup.failures.filter(f => f.walletId !== walletId)
    if (next.length !== this.preferences.backup.failures.length) {
      this.preferences.backup.failures = next
      await this.preferences.update()
    }
  }

  async runAutomaticBackup(walletId: string, password: string): Promise<AutomaticBackupEntry | null> {
    const keep = this.preferences.backup.keep
    if (keep <= 0) return null

    const wallet = await this.walletDAO.getWalletById(walletId)
    if (!wallet) return null

    const dir = this.ensureBackupDirectory()
    const now = new Date()
    const nowSec = Math.floor(now.getTime() / 1000)
    const fileName = automaticBackupFileName(walletId, now)
    const targetPath = path.join(dir, fileName)

    await this.recordBackupFailure(walletId, 'Backup in progress')

    try {
      if (existsSync(targetPath)) {
        const existingBytes = readFileSync(targetPath)
        const valid = validateDwBackupStream(existingBytes, walletId, wallet.network)
        if (valid && valid.automatic) {
          await this.clearBackupFailure(walletId)
          return {
            path: targetPath,
            fileName,
            walletId,
            network: valid.network,
            createdAt: valid.created_at,
            sizeBytes: existingBytes.byteLength,
            automatic: true,
          }
        }
        renameSync(targetPath, uniqueIncompletePath(targetPath))
      }

      const mnemonic = await this.walletCredentialsService.exportMnemonic(walletId, password)
      const {addressLabels, appTables} = await this.collectWalletMetadata(walletId)
      const bytes = encryptDwBackup({
        walletId,
        network: wallet.network,
        name: wallet.label,
        mnemonic,
        addressLabels,
        appTables,
        automatic: true,
        createdAt: nowSec,
        appVersion: this.appVersion,
        passphrase: password,
      })

      atomicWriteFile(targetPath, bytes, walletId)
      await this.clearBackupFailure(walletId)

      this.rotateAutomaticBackups(walletId, keep, targetPath, nowSec)

      return {
        path: targetPath,
        fileName,
        walletId,
        network: wallet.network,
        createdAt: nowSec,
        sizeBytes: bytes.byteLength,
        automatic: true,
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      await this.recordBackupFailure(walletId, reason)
      throw err
    }
  }

  private rotateAutomaticBackups(
    walletId: string,
    keep: number,
    justWrittenPath: string,
    nowSec: number,
  ): void {
    const complete = this.listAutomaticBackups(walletId)
    const toDelete = selectBackupsToPrune(complete, keep, justWrittenPath, nowSec)
    for (const entry of toDelete) {
      try {
        unlinkSync(entry.path)
      } catch (err) {
        log.warn(`failed to rotate backup ${entry.path}:`, err)
      }
    }

    const dir = this.getBackupDirectory()
    const newest = complete.find(e => e.walletId === walletId)
    if (!newest || !existsSync(dir)) return
    const cutoff = Date.now() - BACKUP_TEMP_MAX_AGE_MS
    for (const name of readdirSync(dir)) {
      if (!name.startsWith(`.${walletId}.tmp-`)) continue
      const fullPath = path.join(dir, name)
      try {
        const st = lstatSync(fullPath)
        if (st.isFile() && st.mtimeMs < cutoff && newest.createdAt * 1000 > st.mtimeMs) {
          unlinkSync(fullPath)
        }
      } catch {
        // Leave unreadable temp files untouched.
      }
    }
  }

  async importDashCoreWallet(
    filePath: string,
    network: Network,
    password: string,
    options?: CoreImportOptions,
  ): Promise<CoreImportResult> {
    const stat = statSync(filePath)
    if (!stat.isFile() || stat.size > DWBACKUP_MAX_FILE_BYTES) {
      throw new DwBackupError('corrupt', 'Invalid wallet file')
    }
    const bytes = readFileSync(filePath)
    const kind = detectWalletFileKind(bytes)
    const warnings: string[] = []
    let mnemonic: string | null = null
    let labels: Array<{address: string; label: string}> = []
    let keysImported = 0
    let keysNotImported = 0
    let scriptsNotImported = 0

    if (kind === 'dumpWallet') {
      const dump = parseDumpWallet(bytes.toString('utf8'))
      mnemonic = dump.hd?.mnemonic.trim() || null
      scriptsNotImported = dump.scripts.length
      labels = dump.keys
        .filter((k): k is typeof k & {role: {kind: 'label'; label: string}} =>
          k.role.kind === 'label' && k.role.label.length > 0 && k.address.length > 0,
        )
        .map(k => ({address: k.address, label: k.role.label}))
      if (!mnemonic) {
        throw new DwBackupError(
          'invalid_argument',
          'This dumpwallet file has no HD mnemonic. Only HD Dash Core wallets can be imported.',
        )
      }
      keysImported = dump.keys.filter(k => k.hdkeypath !== null).length
      keysNotImported = dump.keys.length - keysImported
    } else if (kind === 'importDescriptorsJson') {
      const parsed = parseImportDescriptorsJson(bytes.toString('utf8'))
      if (parsed.network && parsed.network !== network) {
        throw new DwBackupError(
          'network_mismatch',
          `Descriptors are for ${parsed.network}, expected ${network}`,
        )
      }
      if (!parsed.mnemonic) {
        throw new DwBackupError(
          'invalid_argument',
          'Descriptor file does not include a BIP-39 mnemonic.',
        )
      }
      mnemonic = parsed.mnemonic
      if (parsed.otherChains > 0) {
        warnings.push(`${parsed.otherChains} non-standard descriptor chain(s) were skipped.`)
      }
    } else if (kind === 'walletDatBdb' || kind === 'walletDatSqlite') {
      const pairs = kind === 'walletDatBdb'
        ? readBdbPairs(bytes)
        : await readSqliteWalletPairs(filePath)
      const parsed = parseCoreWalletRecords(pairs, options?.filePassphrase ?? undefined)
      if (parsed.network && parsed.network !== network) {
        throw new DwBackupError(
          'network_mismatch',
          `wallet.dat is for ${parsed.network}, expected ${network}`,
        )
      }
      mnemonic = parsed.mnemonic
      scriptsNotImported = parsed.scriptsCount
      keysNotImported = parsed.looseKeys
      labels = parsed.addressBook
        .filter(e => e.label.length > 0)
        .map(e => ({address: e.address, label: e.label}))
      if (!mnemonic) {
        throw new DwBackupError(
          'invalid_argument',
          parsed.encrypted && !options?.filePassphrase
            ? 'This wallet.dat is encrypted. Enter its passphrase to continue.'
            : 'No BIP-39 mnemonic found in this wallet.dat.',
        )
      }
    } else {
      throw new DwBackupError('invalid_argument', 'Unsupported wallet file format')
    }

    const walletId = await this.walletService.createWallet(mnemonic, network, password, {
      label: options?.label?.trim() || null,
    })

    let labelsImported = 0
    for (const item of labels) {
      const updated = await this.knex('addresses')
        .where({wallet_id: walletId, address: item.address})
        .update({label: item.label})
      if (updated > 0) labelsImported += 1
    }

    await this.runAutomaticBackup(walletId, password).catch(err =>
      log.warn(`automatic backup after Core import failed for ${walletId}:`, err),
    )

    return {
      walletId,
      kind,
      network,
      labelsImported,
      keysImported,
      keysNotImported,
      scriptsNotImported,
      warnings,
    }
  }

  async exportDashCoreWallet(
    walletId: string,
    format: CoreExportFormat,
    password: string,
    targetPath?: string,
  ): Promise<CoreExportResult | null> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const mnemonic = await this.walletCredentialsService.exportMnemonic(walletId, password)
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const addressLabels = new Map<string, string>()
    for (const addr of [...grouped.receiving, ...grouped.change]) {
      if (addr.label) addressLabels.set(addr.address, addr.label)
    }

    const ext = format === 'dumpWallet' ? '-dumpwallet.txt' : '-descriptors.json'
    let outputPath = targetPath
    if (!outputPath) {
      const defaultName = userExportFileName(wallet.label ?? walletId, new Date(), ext)
      const saveResult = await dialog.showSaveDialog({
        title: format === 'dumpWallet' ? 'Export Dash Core dumpwallet' : 'Export Dash Core Descriptors',
        defaultPath: path.join(this.ensureBackupDirectory(), defaultName),
        filters: format === 'dumpWallet'
          ? [{name: 'Text File', extensions: ['txt']}]
          : [{name: 'JSON File', extensions: ['json']}],
      })
      if (saveResult.canceled || !saveResult.filePath) {
        return null
      }
      outputPath = saveResult.filePath
    }

    const buildInput = {
      mnemonic,
      network: wallet.network,
      receivingCount: Math.max(grouped.receiving.length, 20),
      changeCount: Math.max(grouped.change.length, 20),
      addressLabels,
      appVersion: this.appVersion,
    }

    const built = format === 'dumpWallet'
      ? buildDashCoreDumpWallet(buildInput)
      : buildDashCoreDescriptorsExport(buildInput)

    const dir = path.dirname(outputPath)
    mkdirSync(dir, {recursive: true})
    const tmpPath = makeTempPath(outputPath, EXPORT_USER_TEMP_TAG)
    await this.recordExportStaging(tmpPath)
    try {
      writeAndSyncTemp(tmpPath, Buffer.from(built.content, 'utf8'))
      renameSync(tmpPath, outputPath)
    } finally {
      if (existsSync(tmpPath)) {
        try {
          unlinkSync(tmpPath)
        } catch {
          // Recorded in exportStagingPaths for cleanup on next launch.
        }
      }
      if (!existsSync(tmpPath)) {
        await this.clearExportStaging(tmpPath)
      }
    }

    return {
      path: outputPath,
      walletId: wallet.walletId,
      format,
      keyCount: built.keyCount,
      warnings: [
        'Exported file contains unencrypted private keys. Store it offline and delete it after importing.',
      ],
    }
  }
}
