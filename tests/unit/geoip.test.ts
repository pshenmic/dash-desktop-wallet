import {createHash} from 'crypto'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {GEOIP_DB_FILENAME, GEOIP_RELEASE_URL} from '../../src/main/src/constants/geoip'
import type {GeoIPCountryResponse} from '../../src/main/src/types/GeoIP'
import {geoIPCountryCode, serviceAddressHost} from '../../src/main/src/utils/geoip'

const mocks = vi.hoisted(() => ({fetch: vi.fn()}))

vi.mock('electron', () => ({net: {fetch: mocks.fetch}}))
vi.mock('mmdb-lib', () => ({
  Reader: class {
    constructor(private readonly db: Buffer) {}

    get(): unknown {
      return JSON.parse(this.db.toString('utf8'))
    }
  },
}))

const {GeoIPService} = await import('../../src/main/src/services/app/GeoIPService')

const database = (country: string): Buffer => Buffer.from(JSON.stringify({country_code: country}))
const digest = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

const jsonResponse = (body: unknown): Response => ({
  ok: true,
  status: 200,
  headers: new Headers(),
  json: async () => body,
}) as unknown as Response

const bytesResponse = (data: Buffer): Response => ({
  ok: true,
  status: 200,
  headers: new Headers(),
  arrayBuffer: async () => Uint8Array.from(data).buffer,
}) as unknown as Response

const releaseResponse = (databaseDigest: string): Response =>
  jsonResponse({
    assets: [{
      name: GEOIP_DB_FILENAME,
      browser_download_url: 'https://example.test/dbip-country.mmdb',
      digest: `sha256:${databaseDigest}`,
    }],
  })

let directory: string
let dbPath: string

beforeEach(async () => {
  mocks.fetch.mockReset()
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'geoip-'))
  dbPath = path.join(directory, GEOIP_DB_FILENAME)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})

afterEach(async () => {
  vi.restoreAllMocks()
  await fs.rm(directory, {recursive: true, force: true})
})

describe('service address GeoIP helpers', () => {
  it('extracts IPv4 and IPv6 hosts and rejects unassigned or invalid addresses', () => {
    expect(serviceAddressHost('1.2.3.4:19999')).toBe('1.2.3.4')
    expect(serviceAddressHost('[2001:db8::1]:19999')).toBe('2001:db8::1')
    expect(serviceAddressHost('2001:db8::1')).toBe('2001:db8::1')
    expect(serviceAddressHost('[::]:0')).toBeNull()
    expect(serviceAddressHost('0.0.0.0:0')).toBeNull()
    expect(serviceAddressHost('localhost:19999')).toBeNull()
    expect(serviceAddressHost('https://1.2.3.4:1443')).toBe('1.2.3.4')
    expect(serviceAddressHost('https://[2001:db8::1]:1443')).toBe('2001:db8::1')
    expect(serviceAddressHost('https://node.example.org:1443')).toBeNull()
    expect(serviceAddressHost(null)).toBeNull()
  })

  it('reads the country code from either MMDB response shape', () => {
    expect(geoIPCountryCode({country_code: 'de'})).toBe('DE')
    expect(geoIPCountryCode({country: {iso_code: 'US'}} as GeoIPCountryResponse)).toBe('US')
    expect(geoIPCountryCode(null)).toBeNull()
  })
})

describe('GeoIP database service', () => {
  it('loads an existing database and keeps it when the release digest matches', async () => {
    const current = database('US')
    await fs.writeFile(dbPath, current)
    mocks.fetch.mockResolvedValueOnce(releaseResponse(digest(current)))
    const service = new GeoIPService(directory)

    await service.refresh()

    expect(service.countryCode('1.2.3.4:19999')).toBe('US')
    expect(mocks.fetch).toHaveBeenCalledTimes(1)
    expect(String(mocks.fetch.mock.calls[0][0])).toBe(GEOIP_RELEASE_URL)
  })

  it('downloads, verifies and swaps in a newer database', async () => {
    const old = database('US')
    const next = database('DE')
    await fs.writeFile(dbPath, old)
    mocks.fetch
      .mockResolvedValueOnce(releaseResponse(digest(next)))
      .mockResolvedValueOnce(bytesResponse(next))
    const service = new GeoIPService(directory)

    await service.refresh()

    expect(service.countryCode('1.2.3.4:19999')).toBe('DE')
    expect(await fs.readFile(dbPath)).toEqual(next)
    expect(mocks.fetch).toHaveBeenCalledTimes(2)
    expect(String(mocks.fetch.mock.calls[1][0])).toBe('https://example.test/dbip-country.mmdb')
  })

  it('downloads the database on first run', async () => {
    const first = database('DE')
    mocks.fetch
      .mockResolvedValueOnce(releaseResponse(digest(first)))
      .mockResolvedValueOnce(bytesResponse(first))
    const service = new GeoIPService(directory)

    await service.refresh()

    expect(service.countryCode('1.2.3.4:19999')).toBe('DE')
    expect(await fs.readFile(dbPath)).toEqual(first)
  })

  it('keeps the old database when the download checksum does not match', async () => {
    const old = database('US')
    const next = database('DE')
    await fs.writeFile(dbPath, old)
    mocks.fetch
      .mockResolvedValueOnce(releaseResponse(digest(next)))
      .mockResolvedValueOnce(bytesResponse(database('FR')))
    const service = new GeoIPService(directory)

    await service.refresh()

    expect(service.countryCode('1.2.3.4:19999')).toBe('US')
    expect(await fs.readFile(dbPath)).toEqual(old)
  })

  it('has no answer before a database is available', () => {
    const service = new GeoIPService(directory)

    expect(service.countryCode('1.2.3.4:19999')).toBeNull()
  })
})
