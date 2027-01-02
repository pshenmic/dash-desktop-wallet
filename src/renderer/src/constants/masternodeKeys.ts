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
export const BLS_PUBLIC_KEY_HEX_PATTERN = /^[0-9a-fA-F]{96}$/
export const SECP256K1_PUBLIC_KEY_HEX_PATTERN = /^(?:[0-9a-fA-F]{66}|[0-9a-fA-F]{130})$/
export const KEY_HEX_DEDUPE_PATTERN = /^(?:[0-9a-fA-F]{64}|[0-9a-fA-F]{66}|[0-9a-fA-F]{96}|[0-9a-fA-F]{130})$/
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

export const OPERATOR_PAYOUT_ADDRESS_LABEL = 'Masternode operator payout'
export const GENERIC_COLLATERAL_LABELS: readonly string[] = [
  'Regular masternode collateral',
  'Evonode collateral',
]

export const VERIFIED_ROLE_ORDER: readonly MasternodeKeyRole[] = ['owner', 'voting', 'operator']

export const KEY_IMPORT_COPY = {
  modalDescription: 'Paste private keys (WIF or BLS secret) to sign and manage nodes, or watch-only addresses and public keys to monitor them without a password.',
  importTabLabel: 'Import',
  importedKeysTabLabel: 'Imported keys',
  inputLabel: 'Keys & watch-only identifiers',
  inputPlaceholder: 'Paste WIF, BLS secret, Dash address, or public key…',
  autoDetectHint: 'Supports multiple entries at once: Dash WIF & 64-hex BLS secret keys (signing), plus Dash P2PKH addresses, 66/130-hex secp256k1 public keys, and 96-hex BLS public keys (watch-only).',
  checkingShort: 'Checking…',
  listSyncingBadge: 'List syncing',
  invalidKeyShort: 'Invalid key',
  noNodeFoundShort: 'No node found',
  noOnChainMatchBadge: 'No on-chain match',
  pendingShareBadge: 'Pending share',
  mainnetKeyShort: 'Mainnet key',
  testnetKeyShort: 'Testnet key',
  mainnetAddressShort: 'Mainnet address',
  testnetAddressShort: 'Testnet address',
  removeInvalidTemplate: 'Remove invalid ({count})',
  removeKeyLabel: 'Remove key',
  removeButton: 'Remove',
  removingButton: 'Removing…',
  addAnotherKeyPlaceholder: 'Paste or type another key or address…',
  ownerAddressLabel: 'Owner address',
  votingAddressLabel: 'Voting address',
  ownerAndVotingAddressLabel: 'Owner & voting address',
  derivedAddressLabel: 'Address',
  pendingShareMatchTemplate: 'Pending shared registration · Share {shares}',
  alreadyImportedBadge: 'Already imported',
  watchOnlyBadge: 'Watch-only',
  signingBadge: 'Signing',
  upgradeBadge: 'Upgrade',
  invalidKeyOrAddressFormat: 'Unrecognized key or address. Paste a Dash WIF, 64-hex BLS secret, P2PKH address, 66/130-hex public key, or 96-hex BLS public key.',
  copyPublicKeyLabel: 'Copy public key',
  importedKeysEmptyTitle: 'No imported keys yet',
  importedKeysEmptyDescription: 'Import signing private keys or watch-only addresses and public keys from the Import tab.',
  returnToWizardLabel: 'Return to wizard',
} as const

export const KEY_INPUT_CONTAINER_CLASS = 'rounded-2xl border border-dash-primary-dark-blue/15 dark:border-white/15 dash-block-5 focus-within:border-dash-brand dark:focus-within:border-dash-mint p-2.5 flex flex-col gap-2 transition-colors'
export const KEY_BLOCKS_LIST_CLASS = 'max-h-[22rem] overflow-y-auto scrollbar-custom flex flex-col gap-1.5'
export const KEY_DRAFT_INPUT_CLASS = 'w-full bg-transparent px-1 py-0.5 font-mono text-xs outline-none dash-text-default placeholder:font-sans placeholder:text-xs placeholder:text-current placeholder:opacity-40'
export const KEY_BLOCK_REMOVE_BUTTON_CLASS = 'shrink-0 rounded-md p-1 opacity-55 transition-opacity hover:opacity-100 disabled:opacity-30 cursor-pointer'
export const KEY_CARD_MATCHED_CLASS = 'flex flex-col gap-1.5 rounded-xl border border-dash-green/40 bg-dash-green-5 px-3 py-2'
export const KEY_CARD_ERROR_CLASS = 'flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/[0.06] px-2.5 py-1.5'
export const KEY_CARD_NEUTRAL_CLASS = 'flex items-center gap-2 rounded-xl border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block px-2.5 py-1.5'
export const KEY_MATCHED_NODE_ROW_CLASS = 'flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-dash-green/20 bg-white/45 dark:bg-white/[0.03] px-2.5 py-1'
export const KEY_MODAL_TAB_LIST_CLASS = 'mt-4 inline-flex items-center gap-1 rounded-xl bg-dash-primary-dark-blue/6 dark:bg-white/6 p-1'
export const KEY_MODAL_TAB_ACTIVE_CLASS = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold shadow-sm dash-text-default dark:bg-dash-primary-dark-blue'
export const KEY_MODAL_TAB_INACTIVE_CLASS = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-dash-primary-dark-blue/55 transition-colors hover:text-dash-primary-dark-blue dark:text-white/55 dark:hover:text-white'
export const KEY_MODAL_TAB_COUNT_ACTIVE_CLASS = 'rounded-full bg-dash-brand/12 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
export const KEY_MODAL_TAB_COUNT_INACTIVE_CLASS = 'rounded-full bg-dash-primary-dark-blue/8 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-dash-primary-dark-blue/50 dark:bg-white/10 dark:text-white/50'
export const KEY_IMPORTED_LIST_CLASS = 'max-h-[24rem] overflow-y-auto scrollbar-custom flex flex-col gap-2'
export const KEY_IMPORTED_CARD_CLASS = 'flex flex-col gap-2 rounded-xl border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block px-3 py-2.5'
export const KEY_IMPORTED_NODE_ROW_CLASS = 'flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg bg-dash-primary-dark-blue/[0.04] dark:bg-white/[0.04] px-2.5 py-1'
export const KEY_COPY_BUTTON_CLASS = 'size-5! shrink-0 rounded-full! bg-dash-primary-dark-blue/6! hover:bg-dash-primary-dark-blue/12! dark:bg-white/8! dark:hover:bg-white/14!'
