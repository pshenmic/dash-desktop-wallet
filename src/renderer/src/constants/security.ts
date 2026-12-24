import type { AutoLockMinutes } from '@renderer/api/types'

export const SECURITY_PIN_LENGTH = 6
export const SECURITY_ACTIVITY_EVENTS = ['mousemove', 'keydown', 'pointerdown'] as const
export const SECURITY_AUTO_LOCK_CHECK_INTERVAL_MS = 10_000
export const SECURITY_CLOCK_BACK_TOLERANCE_MS = 5_000

export const AUTO_LOCK_OPTIONS: Array<{ value: AutoLockMinutes; label: string }> = [
  { value: 0, label: 'Off' },
  { value: 1, label: '1m' },
  { value: 5, label: '5m' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 60, label: '60m' },
]

export type SpendingLimitPresetId = '0' | '10000000' | '100000000' | '500000000' | '1000000000' | 'custom'

export const SPENDING_LIMIT_OPTIONS: Array<{ value: SpendingLimitPresetId; label: string; duffs: bigint | null }> = [
  { value: '0', label: 'Always ask', duffs: 0n },
  { value: '10000000', label: '0.1 DASH', duffs: 10_000_000n },
  { value: '100000000', label: '1 DASH', duffs: 100_000_000n },
  { value: '500000000', label: '5 DASH', duffs: 500_000_000n },
  { value: '1000000000', label: '10 DASH', duffs: 1_000_000_000n },
  { value: 'custom', label: 'Custom', duffs: null },
]

export const SECURITY_COPY = {
  sectionTitle: 'Security & Unlocking',
  autoLockTitle: 'Auto-lock timer',
  autoLockDescription: 'Automatically lock the wallet after a period of inactivity.',
  lockOnSleepTitle: 'Lock on system sleep',
  lockOnSleepDescription: 'Wipe the unlock session and lock when your computer sleeps or locks.',
  spendingLimitTitle: 'Unlock-once spending limit',
  spendingLimitDescription: 'Routine sends under this session budget will not re-prompt. Secret reveals always require your master password.',
  spendingLimitCustomPlaceholder: 'DASH amount',
  quickUnlockTitle: 'Quick Unlock',
  quickUnlockDescription: 'Use a 6-digit PIN or OS biometric prompt to unlock faster. Your master password is never stored.',
  quickUnlockPinLabel: '6-digit PIN',
  quickUnlockOsUnavailable: 'Unavailable on this system.',
  setupPinButton: 'Set up PIN…',
  changePinButton: 'Change PIN…',
  disablePinButton: 'Disable PIN',
  enableOsButton: 'Enable',
  disableOsButton: 'Disable',
  hideOnLaunchTitle: 'Hide balances on launch',
  hideOnLaunchDescription: 'Start the app in Discreet Mode with all balances and amounts masked.',
  discreetModeTitle: 'Discreet Mode',
  discreetModeDescription: 'Mask balances, fiat values, and amounts across the wallet (Ctrl+Shift+D).',
  pinModalSetupTitle: 'Set up Quick Unlock PIN',
  pinModalChangeTitle: 'Change Quick Unlock PIN',
  pinModalUnlockTitle: 'Unlock with PIN',
  pinModalVerifyPasswordStep: 'Confirm your master password to configure a Quick Unlock PIN.',
  pinModalEnterNewStep: 'Choose a 6-digit PIN.',
  pinModalConfirmNewStep: 'Enter your new 6-digit PIN again to confirm.',
  pinModalUnlockStep: 'Enter your 6-digit Quick Unlock PIN.',
  pinMismatchError: 'PINs do not match. Please try again.',
  pinKeypadDigits: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const,
} as const
