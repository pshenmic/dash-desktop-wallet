import type { AUTO_LOCK_MINUTES_OPTIONS, QUICK_UNLOCK_MODES } from '../constants/security'

export type AutoLockMinutes = (typeof AUTO_LOCK_MINUTES_OPTIONS)[number]
export type QuickUnlockMode = (typeof QUICK_UNLOCK_MODES)[number]
export type SessionSpendPurpose = 'spend' | 'secretReveal'
export type SystemPowerLockReason = 'suspend' | 'lock-screen'

export interface PinHashRecord {
  hash: string
  salt: string
  iterations: number
  failedAttempts: number
  lockedUntilMs: number | null
}

export interface OsQuickUnlockRecord {
  encryptedProof: string
  enrolledAtMs: number
}

export interface WalletQuickUnlockEntry {
  pin?: PinHashRecord
  os?: OsQuickUnlockRecord
}

export interface QuickUnlockStore {
  version: 1
  wallets: Record<string, WalletQuickUnlockEntry>
}

export interface SecuritySettings {
  autoLockMinutes: AutoLockMinutes
  lockOnSleep: boolean
  spendingLimitDuffs: bigint
  quickUnlockMode: QuickUnlockMode
  hideBalancesOnLaunch: boolean
  osAuthAvailable: boolean
  osAuthProvider: string | null
  pinEnrolled: boolean
  osEnrolled: boolean
  pinLockedUntilMs: number | null
  pinFailedAttempts: number
  pinAttemptsUntilLockout: number
  sessionActive: boolean
  sessionSpentDuffs: bigint
}

export interface SecuritySettingsUpdate {
  autoLockMinutes?: AutoLockMinutes
  lockOnSleep?: boolean
  spendingLimitDuffs?: bigint
  quickUnlockMode?: QuickUnlockMode
  hideBalancesOnLaunch?: boolean
}

export type EnrollQuickUnlockParams =
  | { walletId: string; password: string; mode: 'pin'; pin: string }
  | { walletId: string; password: string; mode: 'os' }

export type UnlockWithQuickAuthParams =
  | { walletId: string; mode: 'pin'; pin: string }
  | { walletId: string; mode: 'os' }

export interface QuickAuthResult {
  ok: boolean
  error?: string
  waitSecs?: number
  lockedUntilMs?: number | null
  wiped?: boolean
  failedAttempts?: number
  attemptsUntilLockout?: number
}

export type SessionSpendReason =
  | 'authorized'
  | 'secretRevealAlwaysRequiresPassword'
  | 'noSession'
  | 'limitDisabled'
  | 'limitExceeded'

export interface SessionSpendAuthorization {
  authorized: boolean
  requirePassword: boolean
  remainingDuffs: bigint
  sessionSpentDuffs: bigint
  limitDuffs: bigint
  reason: SessionSpendReason
}

export interface OsAuthStatus {
  available: boolean
  provider: string | null
}

export interface OsAuthAdapter {
  getStatus(): OsAuthStatus
  isEncryptionAvailable(): boolean
  encryptString(plaintext: string): string
  decryptString(ciphertextBase64: string): string
  promptUser(reason: string): Promise<{ ok: boolean; error?: string }>
}

export interface PinLockoutState {
  waitSecs: number
  shouldWipe: boolean
  attemptsUntilLockout: number
}

export interface UnlockSession {
  walletId: string
  unlockedAtMs: number
  spentDuffs: bigint
}
