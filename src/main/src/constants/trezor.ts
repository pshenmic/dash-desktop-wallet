import type { Network } from '../types/Network'

export const TREZOR_HARDENED = 0x8000_0000

export const TREZOR_USB_VENDOR_ID = 0x1209
export const TREZOR_USB_PRODUCT_ID = 0x53c1

export const TREZOR_EMULATOR_HOST = '127.0.0.1'
export const TREZOR_EMULATOR_PORT = 21324
export const TREZOR_EMULATOR_PROBE_MS = 250

export const TREZOR_PACKET_SIZE = 64
export const TREZOR_CHUNK_DATA_SIZE = 63
export const TREZOR_MAX_MESSAGE_BYTES = 64 * 1024
export const TREZOR_MAX_SIGNED_TX_BYTES = 100_000
export const TREZOR_MAX_INPUTS = 128
export const TREZOR_MAX_OUTPUTS = 128
export const TREZOR_MAX_EXCHANGE_STEPS = 100_000
export const TREZOR_MAX_UNLOCK_STEPS = 128

export const TREZOR_SESSION_TIMEOUT_MS = 15 * 60 * 1000
export const TREZOR_PROMPT_TIMEOUT_MS = 3 * 60 * 1000
export const TREZOR_PACKET_TIMEOUT_MS = 2_000
export const TREZOR_CLEANUP_TIMEOUT_MS = 1_000

export const TREZOR_PIN_MIN_LENGTH = 1
export const TREZOR_PIN_MAX_LENGTH = 50
export const TREZOR_PASSPHRASE_MAX_BYTES = 50
export const TREZOR_MESSAGE_MAX_BYTES = 1024
export const TREZOR_XPUB_MAX_LENGTH = 112

export const TREZOR_PIN_GRID: readonly (readonly number[])[] = [
  [7, 8, 9],
  [4, 5, 6],
  [1, 2, 3],
]

export const TREZOR_CAPABILITY_BITCOIN = 1
export const TREZOR_CAPABILITY_BITCOIN_LIKE = 2

export const TREZOR_COIN_CONFIG: Record<Network, { coinName: string; accountPath: readonly [number, number, number] }> = {
  mainnet: {
    coinName: 'Dash',
    accountPath: [(44 | TREZOR_HARDENED) >>> 0, (5 | TREZOR_HARDENED) >>> 0, (0 | TREZOR_HARDENED) >>> 0],
  },
  testnet: {
    coinName: 'Dash Testnet',
    accountPath: [(44 | TREZOR_HARDENED) >>> 0, (1 | TREZOR_HARDENED) >>> 0, (0 | TREZOR_HARDENED) >>> 0],
  },
}

// Dash extended public key magic bytes (drkp -> standard xpub)
export const TREZOR_DASH_DRKP_VERSION = [0x02, 0xfe, 0x52, 0xcc] as const
export const TREZOR_STANDARD_XPUB_VERSION = [0x04, 0x88, 0xb2, 0x1e] as const
export const TREZOR_STANDARD_TPUB_VERSION = [0x04, 0x35, 0x87, 0xcf] as const

export const TREZOR_MSG = {
  INITIALIZE: 0,
  SUCCESS: 2,
  FAILURE: 3,
  GET_PUBLIC_KEY: 11,
  PUBLIC_KEY: 12,
  SIGN_TX: 15,
  FEATURES: 17,
  PIN_MATRIX_REQUEST: 18,
  PIN_MATRIX_ACK: 19,
  CANCEL: 20,
  TX_REQUEST: 21,
  TX_ACK: 22,
  BUTTON_REQUEST: 26,
  BUTTON_ACK: 27,
  GET_ADDRESS: 29,
  ADDRESS: 30,
  SIGN_MESSAGE: 38,
  MESSAGE_SIGNATURE: 40,
  PASSPHRASE_REQUEST: 41,
  PASSPHRASE_ACK: 42,
  END_SESSION: 83,
} as const

export const TREZOR_FAILURE = {
  ACTION_CANCELLED: 4,
  PIN_CANCELLED: 6,
  PIN_INVALID: 7,
} as const

export const TREZOR_TX_REQ = {
  TXINPUT: 0,
  TXOUTPUT: 1,
  TXMETA: 2,
  TXFINISHED: 3,
  TXEXTRADATA: 4,
} as const

export const TREZOR_PIN_KIND_CURRENT = 1
export const TREZOR_ASSET_UNLOCK_QUORUM_INFO_SIZE = 160

export const TREZOR_USB_NOTICE = 'Physical USB transport uses the WebUSB/emulator adapter in this build; native HID drivers are not bundled. Start a local Trezor emulator on 127.0.0.1:21324 to connect live.'
export const TREZOR_UNSUPPORTED_SOFTWARE_ONLY = 'This operation requires a software wallet. Hardware wallets support Dash Core send, receive, PSBT, and message signing.'
