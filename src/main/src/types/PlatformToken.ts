export type TokenSource = 'default' | 'added'

export type TokenUnreadableReason = 'notFound' | 'unverified'

export type TokenTransferDirection = 'received' | 'sent'

export interface WatchedTokenRow {
  wallet_id: string
  token_id: string
  contract_id: string
  position: number
  name: string
  plural_name: string
  decimals: number
  keeps_transfer_history: number
  transferable: number
  source: TokenSource
  added_at: number
}

export interface WatchedToken {
  walletId: string
  tokenId: string
  contractId: string
  position: number
  name: string
  pluralName: string
  decimals: number
  keepsTransferHistory: boolean
  transferable: boolean
  source: TokenSource
  addedAt: number
}

export interface PlatformTokenInfo {
  tokenId: string
  contractId: string
  position: number
  name: string
  pluralName: string
  decimals: number
  keepsTransferHistory: boolean
  transferable: boolean
  totalSupply: bigint | null
  source: TokenSource
}

export interface PlatformTokenBalance {
  tokenId: string
  source: TokenSource
  token: PlatformTokenInfo | null
  unreadable: TokenUnreadableReason | null
  balance: bigint | null
}

export interface PlatformTokenTransfer {
  id: string
  direction: TokenTransferDirection
  counterparty: string
  amount: bigint
  createdAtMs: number | null
  publicNote: string | null
}

export interface PlatformTokenHistory {
  token: PlatformTokenInfo
  kept: boolean
  transfers: PlatformTokenTransfer[]
}

export interface TransferPlatformTokenParams {
  fromIdentityId: string
  tokenId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

export interface TransferPlatformTokenResult {
  stHash: string
  tokenId: string
  fromIdentityId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

export interface TokenValidationInput {
  fromIdentityId: string
  recipientIdentityId: string
  amountText: string
  decimals: number
  available: bigint
  maxAmount?: bigint
  transferable: boolean
  publicNote: string | null
  keepsTransferHistory: boolean
}
