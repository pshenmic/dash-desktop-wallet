import type { MasternodeKeyRole, Network } from '@renderer/api/types'

export const WIF_NETWORK_BY_BYTE: Readonly<Record<number, Network>> = {
  204: 'mainnet',
  239: 'testnet',
}

export const P2PKH_VERSION_BYTES: Readonly<Record<Network, number>> = {
  mainnet: 76,
  testnet: 140,
}

export const BLS_SECRET_KEY_HEX_PATTERN = /^[0-9a-fA-F]{64}$/
export const DASH_CONF_BLS_PREFIX_PATTERN = /^masternodeblsprivkey\s*=\s*/i
export const KEY_LINE_PREFIX_PATTERN = /^(?:masternodeblsprivkey|operator|owner|voting|privkey|key)\s*[:=]\s*/i
export const KEY_TOKEN_SPLIT_PATTERN = /[\r\n,;]+|\s+/
export const KEY_WRAPPER_QUOTES_PATTERN = /^['"]+|['"]+$/g
export const WIF_UNCOMPRESSED_LEN = 33
export const WIF_COMPRESSED_LEN = 34
export const WIF_COMPRESSED_FLAG = 0x01
export const BLS_LEGACY_LOW_MASK = 0x1f
export const BLS_LEGACY_SIGN_BIT = 0x20
export const BLS_LEGACY_SIGN_SHIFT = 2

export const KEY_CHECK_POLL_MS = 3_000

export const VERIFIED_ROLE_ORDER: readonly MasternodeKeyRole[] = ['owner', 'voting', 'operator']

export const KEY_IMPORT_COPY = {
  checkingMasternodes: 'Checking network masternode list…',
  waitingForSync: 'Waiting for masternode list sync…',
  noMasternodeFound: 'No masternode found for this key',
  alreadyImportedBadge: 'Already imported',
  invalidKeyBadge: 'Invalid key',
} as const

export const KEY_CARD_MATCHED_CLASS = 'flex flex-col gap-2 rounded-[.875rem] border border-dash-green/35 bg-dash-green-5 px-3 py-2.5'
export const KEY_CARD_ERROR_CLASS = 'flex flex-col gap-2 rounded-[.875rem] border border-red-500/35 bg-red-500/[0.06] px-3 py-2.5'
export const KEY_CARD_NEUTRAL_CLASS = 'flex flex-col gap-2 rounded-[.875rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block px-3 py-2.5'
export const KEY_MATCHED_NODE_ROW_CLASS = 'flex flex-col gap-1 rounded-lg border border-dash-green/20 bg-white/40 dark:bg-white/[0.03] px-2.5 py-2'
