export const PROFILE_DISPLAY_NAME_MAX = 25
export const PROFILE_PUBLIC_MESSAGE_MAX = 140
export const PROFILE_DOCUMENT_TYPE = 'profile'

export const MAX_AVATAR_URL_LENGTH = 2048
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024
export const AVATAR_PREVIEW_SIZE_PX = 256
export const AVATAR_FETCH_TIMEOUT_MS = 10_000
export const AVATAR_MAX_REDIRECTS = 3
export const AVATAR_CACHE_TTL_MS = 10 * 60_000
export const AVATAR_CACHE_MAX_ENTRIES = 64

export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const

export const MAX_CONNECT_URI_BYTES = 4096
export const MAX_SIGN_URI_BYTES = 8192
export const APP_CONNECT_MAX_AGE_MS = 10 * 60_000
export const APP_CONNECT_MAX_SKEW_MS = 2 * 60_000
export const APP_SIGN_MAX_AHEAD_SECS = 60 * 60 + 2 * 60

export const STASHED_LINK_TTL_SECS = 7 * 24 * 60 * 60
export const MAX_STASHED_LINKS = 32
export const MAX_NOTIFICATIONS = 200
export const BASE58_ID_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{43,45}$/
export const DASH_CORE_MAINNET_ADDRESS = /^[X7][1-9A-HJ-NP-Za-km-z]{25,34}$/
export const DASH_CORE_TESTNET_ADDRESS = /^[y89][1-9A-HJ-NP-Za-km-z]{25,34}$/
export const PLATFORM_MAINNET_ADDRESS = /^(dash|evo)1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{20,90}$/
export const PLATFORM_TESTNET_ADDRESS = /^(tdash|tevo)1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{20,90}$/
export const SHIELDED_ADDRESS_PATTERN = /^(dash|tdash|ps|tps)1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{40,200}$/
