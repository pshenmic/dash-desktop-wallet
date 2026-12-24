import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import {
  bboxFromRadius,
  boundsCenter,
  buyDashUrl,
  detectImageMime,
  directionsUrl,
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
} from '../../src/main/src/utils/exploreDirectory'
import { crc32, parseWinZipArchive, WinZipAesError } from '../../src/main/src/utils/winzipAes'
import {
  atmKindLabel,
  buildAtmQuery,
  buildMerchantQuery,
  formatBytesCompact,
  formatDiscountBps,
  formatDistance,
  merchantMonogram,
  merchantSubtitle,
  monogramToneIndex,
} from '../../src/renderer/src/utils/exploreDirectory'
import {
  boundsOf,
  groupPins,
  kmApart,
  latLonToWorldPx,
  normalizeBounds,
  viewportBounds,
  worldPxToLatLon,
} from '../../src/renderer/src/utils/mapCluster'

function encryptWinZipCtr(plaintext: Buffer, encKey: Buffer): Buffer {
  const out = Buffer.allocUnsafe(plaintext.length)
  const counter = Buffer.alloc(16, 0)
  const ecb = crypto.createCipheriv('aes-256-ecb', encKey, null)
  ecb.setAutoPadding(false)
  const blocks = Math.ceil(plaintext.length / 16)
  for (let b = 1; b <= blocks; b++) {
    let val = b
    for (let i = 0; i < 8; i++) {
      counter[i] = val & 0xff
      val = Math.floor(val / 256)
    }
    const ks = ecb.update(counter)
    const start = (b - 1) * 16
    const end = Math.min(start + 16, plaintext.length)
    for (let j = start; j < end; j++) {
      out[j] = plaintext[j] ^ ks[j - start]
    }
  }
  ecb.final()
  return out
}

function buildTestWinZipAesArchive(opts: {
  fileName: string
  content: Buffer
  password: string
  comment: string
  aesVersion?: 1 | 2
  compress?: boolean
  tamperAuth?: boolean
}): Buffer {
  const aesVersion = opts.aesVersion ?? 2
  const actualMethod = opts.compress === false ? 0 : 8
  const rawPayload = actualMethod === 8 ? zlib.deflateRawSync(opts.content) : opts.content
  const salt = Buffer.alloc(16, 0x42)
  const derived = crypto.pbkdf2Sync(Buffer.from(opts.password, 'utf8'), salt, 1000, 66, 'sha1')
  const encKey = derived.subarray(0, 32)
  const macKey = derived.subarray(32, 64)
  const pwVerify = derived.subarray(64, 66)

  const ciphertext = encryptWinZipCtr(rawPayload, encKey)
  const auth = Buffer.from(crypto.createHmac('sha1', macKey).update(ciphertext).digest().subarray(0, 10))
  if (opts.tamperAuth) auth[0] ^= 0xff

  const entryData = Buffer.concat([salt, pwVerify, ciphertext, auth])
  const nameBuf = Buffer.from(opts.fileName, 'utf8')
  const commentBuf = Buffer.from(opts.comment, 'utf8')
  const aesExtra = Buffer.alloc(11)
  aesExtra.writeUInt16LE(0x9901, 0)
  aesExtra.writeUInt16LE(7, 2)
  aesExtra.writeUInt16LE(aesVersion, 4)
  aesExtra.write('AE', 6, 'ascii')
  aesExtra.writeUInt8(3, 8)
  aesExtra.writeUInt16LE(actualMethod, 9)

  const crcValue = aesVersion === 1 ? crc32(opts.content) : 0

  const localHeader = Buffer.alloc(30)
  localHeader.writeUInt32LE(0x04034b50, 0)
  localHeader.writeUInt16LE(51, 4)
  localHeader.writeUInt16LE(0x01, 6)
  localHeader.writeUInt16LE(99, 8)
  localHeader.writeUInt16LE(0, 10)
  localHeader.writeUInt16LE(0, 12)
  localHeader.writeUInt32LE(crcValue, 14)
  localHeader.writeUInt32LE(entryData.length, 18)
  localHeader.writeUInt32LE(opts.content.length, 22)
  localHeader.writeUInt16LE(nameBuf.length, 26)
  localHeader.writeUInt16LE(aesExtra.length, 28)

  const localPart = Buffer.concat([localHeader, nameBuf, aesExtra, entryData])

  const cdHeader = Buffer.alloc(46)
  cdHeader.writeUInt32LE(0x02014b50, 0)
  cdHeader.writeUInt16LE(51, 4)
  cdHeader.writeUInt16LE(51, 6)
  cdHeader.writeUInt16LE(0x01, 8)
  cdHeader.writeUInt16LE(99, 10)
  cdHeader.writeUInt16LE(0, 12)
  cdHeader.writeUInt16LE(0, 14)
  cdHeader.writeUInt32LE(crcValue, 16)
  cdHeader.writeUInt32LE(entryData.length, 20)
  cdHeader.writeUInt32LE(opts.content.length, 24)
  cdHeader.writeUInt16LE(nameBuf.length, 28)
  cdHeader.writeUInt16LE(aesExtra.length, 30)
  cdHeader.writeUInt16LE(0, 32)
  cdHeader.writeUInt16LE(0, 34)
  cdHeader.writeUInt16LE(0, 36)
  cdHeader.writeUInt32LE(0, 38)
  cdHeader.writeUInt32LE(0, 42)

  const cdPart = Buffer.concat([cdHeader, nameBuf, aesExtra])

  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(cdPart.length, 12)
  eocd.writeUInt32LE(localPart.length, 16)
  eocd.writeUInt16LE(commentBuf.length, 20)

  return Buffer.concat([localPart, cdPart, eocd, commentBuf])
}

describe('exploreDirectory metadata & URLs', () => {
  it('parses valid Firebase metadata', () => {
    const md5 = crypto.createHash('md5').update('sample').digest('base64')
    const raw = JSON.stringify({
      size: '14000000',
      md5Hash: md5,
      metadata: {
        'Data-Timestamp': '1735000000000',
        'Data-Checksum': 'abc123XYZ',
      },
    })
    const res = parseFirebaseMetadata(Buffer.from(raw, 'utf8'))
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.meta.size).toBe(14_000_000)
      expect(res.meta.timestamp).toBe(1_735_000_000_000)
      expect(res.meta.checksum).toBe('abc123XYZ')
      expect(res.meta.md5?.length).toBe(16)
    }
  })

  it('rejects malformed, invalid checksum, or oversized metadata', () => {
    expect(parseFirebaseMetadata(Buffer.from('not-json'))).toEqual({ ok: false, error: 'badMetadata' })
    expect(
      parseFirebaseMetadata(
        Buffer.from(JSON.stringify({
          size: '100',
          metadata: { 'Data-Timestamp': '1000', 'Data-Checksum': 'bad!chars' },
        })),
      ),
    ).toEqual({ ok: false, error: 'badMetadata' })
    expect(
      parseFirebaseMetadata(
        Buffer.from(JSON.stringify({
          size: String(65 * 1024 * 1024),
          metadata: { 'Data-Timestamp': '1000', 'Data-Checksum': 'ok123' },
        })),
      ),
    ).toEqual({ ok: false, error: 'tooLarge' })
  })

  it('builds network-specific Firebase object URLs and validates source URLs', () => {
    expect(exploreNetOf('mainnet')).toBe('mainnet')
    expect(exploreNetOf('testnet')).toBe('testnet')
    const urls = exploreObjectUrls('mainnet', 'https://example.com/o/')
    expect(urls.metadataUrl).toBe('https://example.com/o/explore%2Fexplore-v4.db')
    expect(urls.mediaUrl).toBe('https://example.com/o/explore%2Fexplore-v4.db?alt=media')
    expect(parseExploreSourceUrl('http://127.0.0.1:8080/o/').hostname).toBe('127.0.0.1')
    expect(() => parseExploreSourceUrl('http://example.com/o/')).toThrow()
    expect(() => parseExploreSourceUrl('https://example.com/o')).toThrow()
  })

  it('validates external websites, tel links, directions, and Buy Dash allowlist', () => {
    expect(websiteUrl('cloudzy.example')).toBe('https://cloudzy.example/')
    expect(websiteUrl('https://bean.example/shop')).toBe('https://bean.example/shop')
    expect(websiteUrl('javascript:alert(1)')).toBeNull()
    expect(websiteUrl('file:///etc/passwd')).toBeNull()
    expect(websiteUrl('https://user:pw@bean.example')).toBeNull()
    expect(websiteUrl('localhost')).toBeNull()

    expect(telUrl('+1 (212) 555-0100')).toBe('tel:+12125550100')
    expect(telUrl('58 212 735 80 08')).toBe('tel:582127358008')
    expect(telUrl('n/a')).toBeNull()

    expect(directionsUrl({ lat: 40.758, lon: -73.9855 }, 'Bean & Co', 'win32')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=40.758,-73.9855',
    )
    expect(directionsUrl({ lat: 40.758, lon: -73.9855 }, 'Bean & Co', 'darwin')).toContain(
      'maps.apple.com/?daddr=40.758,-73.9855',
    )

    expect(buyDashUrl('faucet', 'testnet')).toBe('https://faucet.testnet.networks.dash.org/')
    expect(buyDashUrl('faucet', 'mainnet')).toBeNull()
    expect(buyDashUrl('topper', 'mainnet')).toBe('https://www.topperpay.com/')
    expect(buyDashUrl('kraken', 'mainnet')).toBe('https://www.kraken.com/prices/dash')
  })

  it('validates tile coordinates and detects image mime types', () => {
    expect(isValidTileCoord(0, 0, 0)).toBe(true)
    expect(isValidTileCoord(4, 15, 15)).toBe(true)
    expect(isValidTileCoord(4, 16, 0)).toBe(false)
    expect(isValidTileCoord(20, 0, 0)).toBe(false)
    expect(isValidTileCoord(2.5, 0, 0)).toBe(false)

    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png')
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(detectImageMime(new Uint8Array([1, 2, 3, 4]))).toBeNull()
  })
})

describe('winzipAes extractor', () => {
  it('extracts WinZip AE-2 deflated and stored entries', () => {
    const payload = Buffer.from('SQLite format 3\0' + 'dash-explore-test-data'.repeat(20), 'utf8')
    const zip = buildTestWinZipAesArchive({
      fileName: 'explore.db',
      content: payload,
      password: 'secretPassword123',
      comment: '1735000000000#secretPassword123',
      aesVersion: 2,
      compress: true,
    })
    const entry = parseWinZipArchive(zip)
    expect(entry.encrypted).toBe(true)
    expect(entry.fileName).toBe('explore.db')
    expect(entry.comment).toBe('1735000000000#secretPassword123')
    expect(entry.extract('secretPassword123', 1024 * 1024).equals(payload)).toBe(true)

    const stored = buildTestWinZipAesArchive({
      fileName: 'explore.db',
      content: payload,
      password: 'pw2',
      comment: '1#pw2',
      aesVersion: 1,
      compress: false,
    })
    expect(parseWinZipArchive(stored).extract('pw2', 1024 * 1024).equals(payload)).toBe(true)
  })

  it('rejects wrong password, tampered HMAC, and oversized output', () => {
    const payload = Buffer.from('hello explore db')
    const zip = buildTestWinZipAesArchive({
      fileName: 'explore.db',
      content: payload,
      password: 'correct',
      comment: '1#correct',
    })
    expect(() => parseWinZipArchive(zip).extract('wrong', 1024)).toThrowError(WinZipAesError)

    const tampered = buildTestWinZipAesArchive({
      fileName: 'explore.db',
      content: payload,
      password: 'correct',
      comment: '1#correct',
      tamperAuth: true,
    })
    expect(() => parseWinZipArchive(tampered).extract('correct', 1024)).toThrowError(WinZipAesError)
    expect(() => parseWinZipArchive(zip).extract('correct', 4)).toThrowError(WinZipAesError)
  })
})

describe('geo & FTS math', () => {
  it('computes Haversine distance, antimeridian bounds, and FTS expressions', () => {
    const nyc = { lat: 40.7128, lon: -74.006 }
    const boston = { lat: 42.3601, lon: -71.0589 }
    const dist = haversineKm(nyc, boston)
    expect(dist).toBeGreaterThan(290)
    expect(dist).toBeLessThan(320)

    const wrap = boundsCenter({ south: -10, north: 10, west: 170, east: -170 })
    expect(Math.abs(wrap.lon)).toBe(180)
    expect(isValidCoord(nyc)).toBe(true)
    expect(isValidCoord({ lat: 95, lon: 0 })).toBe(false)
    expect(isValidBounds({ south: 10, north: 20, west: 30, east: 40 })).toBe(true)
    expect(isValidBounds({ south: 30, north: 20, west: 0, east: 10 })).toBe(false)

    const box = bboxFromRadius(nyc, 10)
    expect(box.south).toBeLessThan(nyc.lat)
    expect(box.north).toBeGreaterThan(nyc.lat)

    expect(ftsExpression('coffee shop!')).toBe('"coffee*" "shop*"')
    expect(ftsExpression('   !!!  ')).toBeNull()
  })
})

describe('mapCluster & renderer helpers', () => {
  it('clusters overlapping pins while keeping selected pin separate', () => {
    const points = [
      { id: 'a', x: 100, y: 100 },
      { id: 'b', x: 110, y: 105 },
      { id: 'c', x: 250, y: 250 },
    ]
    const clustered = groupPins(points, 30, null)
    expect(clustered).toHaveLength(2)
    expect(clustered[0].ids).toEqual(['a', 'b'])

    const keepSelected = groupPins(points, 30, 'b')
    expect(keepSelected).toHaveLength(3)
    expect(keepSelected.find((g) => g.ids.includes('b'))?.ids).toEqual(['b'])
  })

  it('round-trips Web Mercator projection and normalizes bounds', () => {
    const nyc = { lat: 40.7128, lon: -74.006 }
    const px = latLonToWorldPx(nyc, 10)
    const back = worldPxToLatLon(px.x, px.y, 10)
    expect(back.lat).toBeCloseTo(nyc.lat, 4)
    expect(back.lon).toBeCloseTo(nyc.lon, 4)

    const vp = viewportBounds(nyc, 8, 600, 400)
    expect(vp.south).toBeLessThan(nyc.lat)
    expect(vp.north).toBeGreaterThan(nyc.lat)

    expect(boundsOf([nyc, { lat: 41, lon: -73 }])).toEqual({
      south: 40.7128,
      north: 41,
      west: -74.006,
      east: -73,
    })
    expect(kmApart(nyc, nyc)).toBe(0)
    expect(normalizeBounds({ lat: -95, lng: 190 }, { lat: 95, lng: 195 }).west).toBe(-170)
  })

  it('formats distances, discounts, monograms, and queries', () => {
    expect(formatDistance(1.24, 'km')).toBe('1.2 km')
    expect(formatDistance(25.7, 'km')).toBe('26 km')
    expect(formatDistance(1.609344, 'mi')).toBe('1.0 mi')
    expect(formatDistance(null)).toBeNull()

    expect(formatDiscountBps(500)).toBe('5% off')
    expect(formatDiscountBps(275)).toBe('2.8% off')
    expect(formatDiscountBps(0)).toBeNull()

    expect(merchantMonogram('Starbucks Coffee')).toBe('SC')
    expect(merchantMonogram('Dash')).toBe('DA')
    expect(monogramToneIndex('Dash')).toBe(monogramToneIndex('Dash'))

    expect(merchantSubtitle({ kind: 'online', nearest: null, locations: 0 })).toBe('Online')
    expect(merchantSubtitle({ kind: 'physical', nearest: null, locations: 4 })).toBe('4 locations')
    expect(atmKindLabel('buyAndSell')).toBe('Buy & Sell')
    expect(formatBytesCompact(2 * 1024 * 1024)).toBe('2.0 MB')

    const mq = buildMerchantQuery({
      text: '  coffee ',
      scope: 'online',
      payment: 'giftCard',
      sort: 'discount',
      at: { lat: 40, lon: -74 },
    })
    expect(mq.text).toBe('coffee')
    expect(mq.at).toBeNull()

    const aq = buildAtmQuery({
      text: ' btm ',
      filter: 'buy',
      at: null,
      bounds: null,
    })
    expect(aq.text).toBe('btm')
    expect(aq.sort).toBe('name')
  })
})
