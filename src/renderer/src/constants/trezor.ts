import type { HardwareDeviceType } from '@renderer/api/types'

export const TREZOR_PIN_GRID: readonly (readonly number[])[] = [
  [7, 8, 9],
  [4, 5, 6],
  [1, 2, 3],
]

export const TREZOR_PIN_MAX = 50
export const TREZOR_PASSPHRASE_MAX_BYTES = 50
export const TREZOR_PROMPT_POLL_MS = 250
export const TREZOR_IDLE_POLL_MS = 2_000

export const TREZOR_MODELS: Array<{
  id: HardwareDeviceType
  name: string
  code: string
  firmware: string
  inputHint: string
}> = [
  {
    id: 'trezor_one',
    name: 'Model One',
    code: 'T1B1',
    firmware: 'FW 1.12.1–1.15.x',
    inputHint: 'Scrambled PIN grid',
  },
  {
    id: 'trezor_t',
    name: 'Model T',
    code: 'T2T1',
    firmware: 'FW 2.9–2.13',
    inputHint: 'On-device touchscreen',
  },
]

export const TREZOR_COPY = {
  sectionTitle: 'Hardware wallets',
  scanButton: 'Scan',
  scanningButton: 'Scanning…',
  connectButton: 'Connect Trezor',
  connectingButton: 'Connecting…',
  labelPlaceholder: 'Wallet label (optional)',
  noDeviceTitle: 'No Trezor detected',
  deviceReadyLabel: 'Ready',
  deviceLockedLabel: 'Locked',
  watchOnlyBadge: 'Hardware · Watch-only',
  verifyOnDevice: 'Verify on Trezor',
  verifyingOnDevice: 'Verifying…',
  verifiedSuccess: 'Address verified on Trezor.',
  signOnTrezor: 'Sign on Trezor',
  confirmOnTrezor: 'Confirm on Trezor',
  signingOnTrezor: 'Waiting for Trezor…',
  softwareOnlyNotice: 'Requires a software wallet. Hardware wallets support Dash Core send, receive, PSBT, and message signing.',
  messageAsciiHint: 'Max 1,024 printable ASCII characters.',
  pinTitle: 'Enter Trezor PIN',
  pinSubtitle: 'Click the positions shown on your Trezor screen.',
  pinSubmit: 'Unlock',
  pinClear: 'Clear',
  passphraseTitle: 'Hidden wallet',
  passphrasePairSubtitle: 'Choose standard wallet or enter a new passphrase.',
  passphraseSubtitle: 'Choose standard wallet or enter your passphrase.',
  passphraseWarning: 'Never enter your recovery words here.',
  standardWallet: 'Use standard wallet',
  passphraseLabel: 'Passphrase',
  passphraseConfirmLabel: 'Confirm passphrase',
  passphraseSubmit: 'Continue',
  passphraseMismatch: 'Passphrases do not match.',
  passphraseTooLong: 'Max 50 UTF-8 bytes after normalization.',
  passphraseNul: 'Null characters are not allowed.',
  pairAddressTitle: 'Verify address',
  pairAddressSubtitle: 'Compare the full address with your Trezor screen.',
  confirmDeviceTitle: 'Confirm on Trezor',
  confirmDeviceSubtitle: 'Check details on your device screen to approve.',
  connectingTitle: 'Connecting',
  connectingSubtitle: 'Opening Trezor session…',
  cancel: 'Cancel',
} as const
