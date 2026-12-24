import {
  BUY_PROVIDER_URLS,
  EXPLORE_EARTH_KM,
  EXPLORE_MAX_ARCHIVE_BYTES,
  EXPLORE_NETWORK_MAP,
  EXPLORE_OBJECT_PATHS,
  TESTNET_FAUCET_URL,
} from '../constants/explore'
import type {
  BuyProvider,
  ExploreBounds,
  ExploreCoord,
  ExploreNet,
  ExploreRemoteMeta,
  ExploreSyncError,
} from '../types/Explore'
import type { Network } from '../types/Network'

export function exploreNetOf(network: Network): ExploreNet {
  return EXPLORE_NETWORK_MAP[network]
}

export function exploreObjectUrls(net: ExploreNet, baseUrl: string): { metadataUrl: string; mediaUrl: string } {
  const encoded = EXPLORE_OBJECT_PATHS[net].replace(/\//g, '%2F')
  return {
    metadataUrl: `${baseUrl}${encoded}`,
    mediaUrl: `${baseUrl}${encoded}?alt=media`,
  }
}

export function parseExploreSourceUrl(raw: string): URL {
  const url = new URL(raw.trim())
  const isLoopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]'
  const schemeAllowed = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback)
  if (!schemeAllowed || !url.pathname.endsWith('/')) {
    throw new Error('DW_EXPLORE_SOURCE must be an https URL ending in /.')
  }
  return url
}

export type ParseMetadataResult =
  | { ok: true; meta: ExploreRemoteMeta }
  | { ok: false; error: ExploreSyncError }

export function parseFirebaseMetadata(bytes: Uint8Array): ParseMetadataResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(bytes).toString('utf8'))
  } catch {
    return { ok: false, error: 'badMetadata' }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'badMetadata' }
  }
  const obj = parsed as {
    size?: unknown
    md5Hash?: unknown
    metadata?: {
      'Data-Timestamp'?: unknown
      'Data-Checksum'?: unknown
    }
  }
  if (typeof obj.size !== 'string' || !/^\d+$/.test(obj.size)) {
    return { ok: false, error: 'badMetadata' }
  }
  const size = Number(obj.size)
  if (!Number.isSafeInteger(size)) {
    return { ok: false, error: 'badMetadata' }
  }
  const rawTimestamp = typeof obj.metadata?.['Data-Timestamp'] === 'string'
    ? obj.metadata['Data-Timestamp'].trim()
    : ''
  if (!/^\d+$/.test(rawTimestamp)) {
    return { ok: false, error: 'badMetadata' }
  }
  const timestamp = Number(rawTimestamp)
  if (!Number.isSafeInteger(timestamp)) {
    return { ok: false, error: 'badMetadata' }
  }
  const checksum = typeof obj.metadata?.['Data-Checksum'] === 'string'
    ? obj.metadata['Data-Checksum'].trim()
    : ''
  if (checksum.length === 0 || checksum.length > 64 || !/^[A-Za-z0-9]+$/.test(checksum)) {
    return { ok: false, error: 'badMetadata' }
  }
  let md5: Uint8Array | null = null
  if (obj.md5Hash != null) {
    if (typeof obj.md5Hash !== 'string') {
      return { ok: false, error: 'badMetadata' }
    }
    const trimmed = obj.md5Hash.trim()
    if (!/^[A-Za-z0-9+/]+=*$/.test(trimmed)) {
      return { ok: false, error: 'badMetadata' }
    }
    const raw = Buffer.from(trimmed, 'base64')
    if (raw.length !== 16) {
      return { ok: false, error: 'badMetadata' }
    }
    md5 = new Uint8Array(raw)
  }
  if (size > EXPLORE_MAX_ARCHIVE_BYTES) {
    return { ok: false, error: 'tooLarge' }
  }
  return { ok: true, meta: { timestamp, checksum, size, md5 } }
}

export function isValidCoord(c: ExploreCoord | null | undefined): c is ExploreCoord {
  return (
    c != null &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lon) &&
    Math.abs(c.lat) <= 90 &&
    Math.abs(c.lon) <= 180
  )
}

export function isValidBounds(b: ExploreBounds | null | undefined): b is ExploreBounds {
  return (
    b != null &&
    Number.isFinite(b.south) &&
    Number.isFinite(b.north) &&
    Number.isFinite(b.west) &&
    Number.isFinite(b.east) &&
    Math.abs(b.south) <= 90 &&
    Math.abs(b.north) <= 90 &&
    b.south <= b.north &&
    Math.abs(b.west) <= 180 &&
    Math.abs(b.east) <= 180
  )
}

export function haversineKm(a: ExploreCoord, b: ExploreCoord): number {
  const rad = Math.PI / 180
  const p1 = a.lat * rad
  const p2 = b.lat * rad
  const dp = p2 - p1
  const dl = (b.lon - a.lon) * rad
  const s = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * EXPLORE_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)))
}

export function boundsCenter(b: ExploreBounds): ExploreCoord {
  const lat = (b.south + b.north) / 2
  let lon = b.west <= b.east ? (b.west + b.east) / 2 : (b.west + b.east + 360) / 2
  if (lon > 180) lon -= 360
  return { lat, lon }
}

export function bboxFromRadius(at: ExploreCoord, radiusKm: number): ExploreBounds {
  const dlat = radiusKm / 111.32
  const cosLat = Math.max(0.01, Math.cos((at.lat * Math.PI) / 180))
  const dlon = radiusKm / (111.32 * cosLat)
  const south = Math.max(-90, at.lat - dlat)
  const north = Math.min(90, at.lat + dlat)
  if (dlon >= 180) {
    return { south, north, west: -180, east: 180 }
  }
  let west = at.lon - dlon
  let east = at.lon + dlon
  if (west < -180) west += 360
  if (east > 180) east -= 360
  return { south, north, west, east }
}

export function ftsExpression(text: string): string | null {
  const words = text
    .split(/[^A-Za-z0-9\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0)
    .slice(0, 6)
    .map((w) => `"${w}*"`)
  return words.length > 0 ? words.join(' ') : null
}

export function websiteUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  const withScheme = trimmed.includes('://') ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(withScheme)
    if (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname.includes('.') &&
      url.username === '' &&
      url.password === ''
    ) {
      return url.toString()
    }
    return null
  } catch {
    return null
  }
}

export function telUrl(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 3 || digits.length > 20) return null
  const plus = raw.trimStart().startsWith('+') ? '+' : ''
  return `tel:${plus}${digits}`
}

export function directionsUrl(
  coord: ExploreCoord,
  name: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const label = encodeURIComponent(name.slice(0, 120))
  if (platform === 'darwin') {
    return `https://maps.apple.com/?daddr=${coord.lat},${coord.lon}&q=${label}`
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${coord.lat},${coord.lon}`
}

export function buyDashUrl(provider: BuyProvider, network: Network): string | null {
  if (provider === 'faucet') {
    return network === 'testnet' ? TESTNET_FAUCET_URL : null
  }
  return BUY_PROVIDER_URLS[provider] ?? null
}

export function isValidTileCoord(z: number, x: number, y: number): boolean {
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) return false
  if (z < 0 || z > 19) return false
  const limit = 2 ** z
  return x >= 0 && x < limit && y >= 0 && y < limit
}

export function detectImageMime(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}
