export const AUTO_LOCK_MINUTES_OPTIONS = [0, 1, 5, 15, 30, 60] as const

export const DEFAULT_AUTO_LOCK_MINUTES = 15
export const DEFAULT_LOCK_ON_SLEEP = true
export const DEFAULT_SPENDING_LIMIT_DUFFS = 0
export const MAX_SPENDING_LIMIT_DUFFS = 2_100_000_000_000_000
export const DEFAULT_HIDE_BALANCES_ON_LAUNCH = false

export const QUICK_UNLOCK_MODES = ['none', 'os', 'pin'] as const
export const DEFAULT_QUICK_UNLOCK_MODE = 'none'

export const PIN_LENGTH = 6
export const PIN_MAX_ATTEMPTS = 5
export const PIN_FIRST_LOCKOUT_SECS = 30
export const PIN_SECOND_LOCKOUT_SECS = 120
export const PIN_WIPE_ATTEMPT = 7

export const PIN_PBKDF2_ITERATIONS = 150_000
export const PIN_SALT_LENGTH = 32
export const PIN_KEY_LENGTH = 32
export const PIN_DIGEST = 'sha512'

export const CLOCK_BACK_TOLERANCE_MS = 5_000

export const QUICK_UNLOCK_FILENAME = 'security-quick-unlock.json'
