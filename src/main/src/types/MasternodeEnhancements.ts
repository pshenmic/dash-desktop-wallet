import type {Network} from './Network'

export type MasternodeWithdrawalStatus = 'pending' | 'sent' | 'failed'

export interface WatchedMasternodeRow {
  wallet_id: string
  pro_tx_hash: string
  label: string | null
  added_at: number
}

export interface WatchedMasternode {
  walletId: string
  proTxHash: string
  label: string | null
  addedAt: number
}

export interface MasternodeWithdrawalRow {
  wallet_id: string
  id: string
  pro_tx_hash: string
  identity_id: string
  amount_credits: string
  destination_address: string
  status: string
  transition_hash: string | null
  error: string | null
  created_at: number
  updated_at: number
}

export interface MasternodeWithdrawal {
  walletId: string
  id: string
  proTxHash: string
  identityId: string
  amountCredits: bigint
  destinationAddress: string
  status: MasternodeWithdrawalStatus
  transitionHash: string | null
  error: string | null
  createdAt: number
  updatedAt: number
}

export type MasternodeRewardSkipReason =
  | 'not_evonode'
  | 'shared'
  | 'no_identity'
  | 'no_transfer_key'
  | 'no_payout_address'
  | 'below_minimum'
  | 'insufficient_for_fee'

export interface MasternodeRewardItem {
  proTxHash: string
  identityId: string | null
  serviceAddress: string | null
  balanceCredits: bigint
  feeCredits: bigint | null
  claimableCredits: bigint
  payoutAddress: string | null
  transferKeyActive: boolean
  canWithdraw: boolean
  skipReason: MasternodeRewardSkipReason | null
}

export interface MasternodeRewardsSummary {
  items: MasternodeRewardItem[]
  totalCredits: bigint
  totalClaimableCredits: bigint
  withdrawableCount: number
}

export type WithdrawAllDestination =
  | {kind: 'payout'}
  | {kind: 'address'; address: string}

export interface WithdrawAllItemRequest {
  proTxHash: string
  identityId: string
  amountCredits: bigint
  payoutAddress?: string | null
}

export interface WithdrawAllItemResult {
  proTxHash: string
  identityId: string
  status: 'sent' | 'failed' | 'skipped'
  amountCredits: bigint
  destinationAddress: string
  transitionHash: string | null
  error: string | null
  withdrawalId: string | null
}

export interface WithdrawAllResult {
  results: WithdrawAllItemResult[]
  sentCount: number
  failedCount: number
  skippedCount: number
  totalWithdrawnCredits: bigint
}

export type StandbyDissolveVariant = 'full' | 'immediate'

export interface SharedStandbyBundle {
  kind: string
  version: number
  network: Network
  proTxHash: string
  shareIndex: number
  shareCount: number
  earlyPeriodBlocks: number
  earlyPenaltyDuffs: bigint
  feeDuffs: bigint
  fullValidFrom: number
  createdAt: number
  fullTxHex: string
  immediateTxHex: string | null
}

export interface SharedStandbyCreateResult {
  bundle: SharedStandbyBundle
  json: string
  fileName: string
}

export interface SharedStandbyFileInspection {
  valid: boolean
  network: Network | null
  proTxHash: string | null
  shareIndex: number | null
  shareCount: number | null
  earlyPenaltyDuffs: bigint | null
  feeDuffs: bigint | null
  fullValidFrom: number | null
  createdAt: number | null
  hasFull: boolean
  hasImmediate: boolean
  fullTxid: string | null
  immediateTxid: string | null
  recommendedVariant: StandbyDissolveVariant | null
  fullValidNow: boolean
  currentHeight: number | null
  error: string | null
}

export interface SharedStandbyBroadcastResult {
  proTxHash: string
  variant: StandbyDissolveVariant
  txid: string
  fee: bigint
  peersAcked: number
}

export interface MasternodeKeyRotationPreview {
  proTxHash: string
  feeDuffs: bigint
  ownerAddress: string
  currentPayoutAddress: string | null
  nextPayoutAddress: string
  currentOperatorPublicKey: string
  nextOperatorPublicKey: string
  operatorUsesWalletKey: boolean
  currentVotingAddress: string
  nextVotingAddress: string
  votingUsesWalletKey: boolean
  operatorChanges: boolean
  votingChanges: boolean
  payoutChanges: boolean
  causesPoseBan: boolean
}
