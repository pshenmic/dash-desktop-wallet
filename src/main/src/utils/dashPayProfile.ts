import {createHash} from 'node:crypto'
import {
  ALLOWED_AVATAR_MIME_TYPES,
  DASH_CORE_MAINNET_ADDRESS,
  DASH_CORE_TESTNET_ADDRESS,
  MAX_AVATAR_URL_LENGTH,
  PLATFORM_MAINNET_ADDRESS,
  PLATFORM_TESTNET_ADDRESS,
  PROFILE_DISPLAY_NAME_MAX,
  PROFILE_PUBLIC_MESSAGE_MAX,
  SHIELDED_ADDRESS_PATTERN,
} from '../constants/dashPayEnhancements'
import type {DashPayProfileUpdate, TipAddressKind} from '../types/DashPayEnhancements'
import type {Network} from '../types/Network'

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fc/i,
  /^\[?fd/i,
  /^\[?fe80:/i,
]

export function isAllowedAvatarMimeType(mimeType: string): boolean {
  const normalized = mimeType.split(';', 1)[0].trim().toLowerCase()
  return (ALLOWED_AVATAR_MIME_TYPES as readonly string[]).includes(normalized)
}

export function normalizeAvatarUrl(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length === 0) throw new Error('Avatar URL is required')
  if (trimmed.length > MAX_AVATAR_URL_LENGTH) throw new Error('Avatar URL is too long')
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) throw new Error('Avatar URL contains invalid characters')

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('Avatar URL is invalid')
  }
  if (parsed.protocol !== 'https:') throw new Error('Avatar URL must use HTTPS')
  if (parsed.username !== '' || parsed.password !== '') throw new Error('Avatar URL must not include credentials')
  if (PRIVATE_HOST_PATTERNS.some(pattern => pattern.test(parsed.hostname))) {
    throw new Error('Avatar URL host is not allowed')
  }
  return parsed.toString()
}

export function validateProfileUpdate(input: DashPayProfileUpdate): DashPayProfileUpdate {
  const displayName = input.displayName?.trim() || null
  const publicMessage = input.publicMessage?.trim() || null
  const rawAvatarUrl = input.avatarUrl?.trim() || null

  if (displayName != null && [...displayName].length > PROFILE_DISPLAY_NAME_MAX) {
    throw new Error(`Display name must be ${PROFILE_DISPLAY_NAME_MAX} characters or fewer`)
  }
  if (publicMessage != null && [...publicMessage].length > PROFILE_PUBLIC_MESSAGE_MAX) {
    throw new Error(`Public message must be ${PROFILE_PUBLIC_MESSAGE_MAX} characters or fewer`)
  }

  const avatarUrl = rawAvatarUrl != null ? normalizeAvatarUrl(rawAvatarUrl) : null
  const avatarHash = avatarUrl != null ? (input.avatarHash?.trim().toLowerCase() || null) : null
  const avatarFingerprint = avatarUrl != null ? (input.avatarFingerprint?.trim().toLowerCase() || null) : null

  if (avatarHash != null && !/^[0-9a-f]{64}$/.test(avatarHash)) {
    throw new Error('Avatar hash must be a 64-character hex SHA-256 digest')
  }
  if (avatarFingerprint != null && !/^[0-9a-f]{16}$/.test(avatarFingerprint)) {
    throw new Error('Avatar fingerprint must be a 16-character hex dHash')
  }

  return {displayName, publicMessage, avatarUrl, avatarHash, avatarFingerprint}
}

export function computeAvatarHash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function computeDHashFromGrid(gray9x8: ArrayLike<number>): string {
  if (gray9x8.length !== 72) throw new Error('dHash grid must contain 72 luminance values (9x8)')
  let value = 0n
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = gray9x8[row * 9 + col]
      const right = gray9x8[row * 9 + col + 1]
      value = (value << 1n) | (left > right ? 1n : 0n)
    }
  }
  return value.toString(16).padStart(16, '0')
}

export function computeDHashFromRgba(rgba: Uint8Array, width: number, height: number): string {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    throw new Error('Invalid RGBA image dimensions')
  }
  const grid = new Uint8Array(72)
  for (let gy = 0; gy < 8; gy++) {
    const sy = Math.min(height - 1, Math.floor((gy + 0.5) * height / 8))
    for (let gx = 0; gx < 9; gx++) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) * width / 9))
      const offset = (sy * width + sx) * 4
      const r = rgba[offset]
      const g = rgba[offset + 1]
      const b = rgba[offset + 2]
      grid[gy * 9 + gx] = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
    }
  }
  return computeDHashFromGrid(grid)
}

export function validateTipAddress(kind: TipAddressKind, address: string, network: Network): string {
  const trimmed = address.trim()
  if (trimmed.length === 0) throw new Error('Address is required')
  if (kind === 'core') {
    const pattern = network === 'mainnet' ? DASH_CORE_MAINNET_ADDRESS : DASH_CORE_TESTNET_ADDRESS
    if (!pattern.test(trimmed)) throw new Error(`Invalid Dash Core ${network} address`)
    return trimmed
  }
  if (kind === 'platform') {
    const pattern = network === 'mainnet' ? PLATFORM_MAINNET_ADDRESS : PLATFORM_TESTNET_ADDRESS
    if (!pattern.test(trimmed)) throw new Error(`Invalid Dash Platform ${network} address`)
    return trimmed
  }
  if (!SHIELDED_ADDRESS_PATTERN.test(trimmed)) throw new Error('Invalid Shielded address')
  return trimmed
}

export function encodeTipAddressBytes(address: string): Uint8Array {
  return new TextEncoder().encode(address.trim())
}

export function decodeTipAddressBytes(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (value instanceof Uint8Array && value.byteLength > 0) {
    const decoded = new TextDecoder().decode(value).trim()
    return decoded.length > 0 ? decoded : null
  }
  if (Array.isArray(value) && value.length > 0 && value.every(entry => typeof entry === 'number')) {
    const decoded = new TextDecoder().decode(Uint8Array.from(value)).trim()
    return decoded.length > 0 ? decoded : null
  }
  return null
}

export function hasAnyProfileField(profile: {
  displayName: string | null
  publicMessage: string | null
  avatarUrl: string | null
}): boolean {
  return profile.displayName != null || profile.publicMessage != null || profile.avatarUrl != null
}
