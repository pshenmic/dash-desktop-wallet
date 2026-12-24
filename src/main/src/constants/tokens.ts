import type { Network } from '../types/Network'

// System contract: identical ID across mainnet and testnet.
// Derived from dashpay/platform packages/token-history-contract/src/lib.rs ID_BYTES.
export const TOKEN_HISTORY_CONTRACT_ID = '43gujrzZgXqcKBiScLa4T8XTDnRhenR9BLx8GWVHjPxF'
export const TOKEN_HISTORY_TRANSFER_DOCUMENT = 'transfer'

export const MAX_WATCHED_TOKENS = 50
export const MAX_TOKEN_TRANSFERS = 50
export const MAX_TOKEN_DECIMALS = 18
export const MAX_TOKEN_NOTE_BYTES = 2048

// Platform consensus cap on a single token transfer (MAX_DISTRIBUTION_PARAM).
export const MAX_IDENTITY_TOKEN_TRANSFER = (1n << 48n) - 1n
export const MAX_U64 = (1n << 64n) - 1n

// Conservative upper bound shown before signing an identity token transfer.
export const TOKEN_TRANSFER_FEE_RESERVE_CREDITS = 300_000_000n

export const TOKEN_RESOLVE_CONCURRENCY = 8

export const DEFAULT_WATCHED_TOKENS: Record<Network, readonly string[]> = {
  mainnet: [],
  testnet: [],
}
