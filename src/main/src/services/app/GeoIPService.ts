import {createHash} from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import {net} from 'electron'
import {Reader} from 'mmdb-lib'
import {
  GEOIP_CHECK_INTERVAL_MS,
  GEOIP_DB_FILENAME,
  GEOIP_RELEASE_URL,
  GEOIP_REQUEST_TIMEOUT_MS,
  GEOIP_USER_AGENT,
} from '../../constants/geoip'
import {GeoIPCountryResponse, GeoIPLookup, GeoIPRelease, GeoIPReleaseAsset} from '../../types/GeoIP'
import {geoIPCountryCode, serviceAddressHost} from '../../utils/geoip'
import {Logger} from '../../utils/logger'

const log = new Logger('geoip')

function assetDigest(asset: GeoIPReleaseAsset): string | null {
  const digest = asset.digest?.replace(/^sha256:/, '').toLowerCase()
  return digest != null && /^[0-9a-f]{64}$/.test(digest) ? digest : null
}

export class GeoIPService implements GeoIPLookup {
  private reader: Reader<GeoIPCountryResponse> | null = null
  private digest: string | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null

  constructor(private readonly directory: string) {}

  private get dbPath(): string {
    return path.join(this.directory, GEOIP_DB_FILENAME)
  }

  start(): void {
    if (this.timer != null) return
    void this.refresh()
    this.timer = setInterval(() => void this.refresh(), GEOIP_CHECK_INTERVAL_MS)
    this.timer.unref()
  }

  shutdown(): void {
    if (this.timer != null) clearInterval(this.timer)
    this.timer = null
  }

  countryCode(serviceAddress: string | null): string | null {
    const reader = this.reader
    if (reader == null) return null
    const host = serviceAddressHost(serviceAddress)
    if (host == null) return null
    return geoIPCountryCode(reader.get(host))
  }

  refresh(): Promise<void> {
    this.running ??= this.update().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async update(): Promise<void> {
    try {
      await this.load()
      await this.checkRelease()
    } catch (err) {
      log.warn('GeoIP database update failed:', err)
    }
  }

  private async load(): Promise<void> {
    if (this.reader != null) return
    try {
      const data = await fs.readFile(this.dbPath)
      const reader = new Reader<GeoIPCountryResponse>(data)
      this.digest = createHash('sha256').update(data).digest('hex')
      this.reader = reader
      log.info(`loaded ${GEOIP_DB_FILENAME} (${data.length} bytes)`)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') log.warn('GeoIP database could not be loaded:', err)
      this.reader = null
      this.digest = null
    }
  }

  private async checkRelease(): Promise<void> {
    const response = await net.fetch(GEOIP_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': GEOIP_USER_AGENT,
      },
      signal: AbortSignal.timeout(GEOIP_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`GitHub release request failed: HTTP ${response.status}`)

    const release = await response.json() as GeoIPRelease
    const asset = release.assets?.find(({name}) => name === GEOIP_DB_FILENAME)
    if (asset == null) throw new Error(`GeoIP database ${GEOIP_DB_FILENAME} is missing from the release`)
    const digest = assetDigest(asset)
    if (digest == null) throw new Error('GeoIP database release has no SHA-256 digest')
    if (this.reader != null && digest === this.digest) {
      log.debug('GeoIP database is up to date')
      return
    }

    log.info(`updating GeoIP database from ${asset.browser_download_url}`)
    const responseData = await net.fetch(asset.browser_download_url, {
      headers: {'User-Agent': GEOIP_USER_AGENT},
      signal: AbortSignal.timeout(GEOIP_REQUEST_TIMEOUT_MS),
    })
    if (!responseData.ok) throw new Error(`GeoIP database download failed: HTTP ${responseData.status}`)
    const data = Buffer.from(await responseData.arrayBuffer())
    const actual = createHash('sha256').update(data).digest('hex')
    if (actual !== digest) throw new Error(`GeoIP database checksum mismatch: expected ${digest}, got ${actual}`)

    const reader = new Reader<GeoIPCountryResponse>(data)
    await fs.mkdir(this.directory, {recursive: true})
    const tempPath = `${this.dbPath}.tmp-${process.pid}`
    try {
      await fs.writeFile(tempPath, data)
      await fs.rename(tempPath, this.dbPath)
    } catch (err) {
      await fs.rm(tempPath, {force: true}).catch(() => {})
      throw err
    }
    this.reader = reader
    this.digest = digest
    log.info(`updated GeoIP database (${data.length} bytes)`)
  }
}
