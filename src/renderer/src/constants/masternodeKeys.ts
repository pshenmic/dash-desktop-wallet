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
export const KEY_DRAFT_LINE_BREAK_PATTERN = /[\r\n]/
export const KEY_DRAFT_SEPARATOR_PATTERN = /[,;]/
export const KEY_DRAFT_ENDS_WITH_SEPARATOR_PATTERN = /[,;]\s*$/
export const KEY_DRAFT_TRAILING_SPACE_PATTERN = /\S\s+$/
export const WIF_UNCOMPRESSED_LEN = 33
export const WIF_COMPRESSED_LEN = 34
export const WIF_COMPRESSED_FLAG = 0x01
export const BLS_LEGACY_LOW_MASK = 0x1f
export const BLS_LEGACY_SIGN_BIT = 0x20
export const BLS_LEGACY_SIGN_SHIFT = 2

export const KEY_CHECK_POLL_MS = 3_000

export const VERIFIED_ROLE_ORDER: readonly MasternodeKeyRole[] = ['owner', 'voting', 'operator']

export const KEY_IMPORT_COPY = {
  checkingShort: 'Checking…',
  waitingForSyncShort: 'Waiting for sync…',
  invalidKeyShort: 'Invalid key',
  noNodeFoundShort: 'No node found',
  preRegistrationBadge: 'Pre-registration',
  pendingShareBadge: 'Pending share',
  mainnetKeyShort: 'Mainnet key',
  testnetKeyShort: 'Testnet key',
  removeInvalidTemplate: 'Remove invalid ({count})',
  removeKeyLabel: 'Remove key',
  addAnotherKeyPlaceholder: 'Paste or type another key…',
  ownerAddressLabel: 'Owner address',
  votingAddressLabel: 'Voting address',
  ownerAndVotingAddressLabel: 'Owner & voting address',
  derivedAddressLabel: 'Address',
  pendingShareMatchTemplate: 'Pending shared registration · Share {shares}',
  alreadyImportedBadge: 'Already imported',
} as const

export const KEY_INPUT_CONTAINER_CLASS = 'rounded-2xl border border-dash-primary-dark-blue/15 dark:border-white/15 dash-block-5 focus-within:border-dash-brand dark:focus-within:border-dash-mint p-2.5 flex flex-col gap-2 transition-colors'
export const KEY_BLOCKS_LIST_CLASS = 'max-h-[22rem] overflow-y-auto scrollbar-custom flex flex-col gap-1.5'
export const KEY_DRAFT_INPUT_CLASS = 'w-full bg-transparent px-1 py-0.5 font-mono text-xs outline-none dash-text-default placeholder:font-sans placeholder:text-xs placeholder:text-current placeholder:opacity-40'
export const KEY_BLOCK_REMOVE_BUTTON_CLASS = 'shrink-0 rounded-md p-1 opacity-55 transition-opacity hover:opacity-100 disabled:opacity-30 cursor-pointer'
export const KEY_CARD_MATCHED_CLASS = 'flex flex-col gap-1.5 rounded-xl border border-dash-green/40 bg-dash-green-5 px-3 py-2'
export const KEY_CARD_ERROR_CLASS = 'flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/[0.06] px-2.5 py-1.5'
export const KEY_CARD_NEUTRAL_CLASS = 'flex items-center gap-2 rounded-xl border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block px-2.5 py-1.5'
export const KEY_MATCHED_NODE_ROW_CLASS = 'flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-dash-green/20 bg-white/45 dark:bg-white/[0.03] px-2.5 py-1'
