import type { SelectableUtxo } from './CoinSelection'

export type CoinJoinPoolState =
  | 'idle'
  | 'queue'
  | 'accepting_entries'
  | 'signing'
  | 'error'

export type CoinJoinPoolMessage =
  | 'already_have'
  | 'denom'
  | 'entries_full'
  | 'existing_tx'
  | 'fees'
  | 'invalid_collateral'
  | 'invalid_input'
  | 'invalid_script'
  | 'invalid_tx'
  | 'maximum'
  | 'mn_list'
  | 'mode'
  | 'non_standard_pubkey'
  | 'not_a_masternode'
  | 'queue_full'
  | 'recent'
  | 'session'
  | 'missing_tx'
  | 'version'
  | 'no_error'
  | 'success'
  | 'entries_added'
  | 'size_mismatch'

export type CoinJoinState =
  | 'disabled'
  | 'idle'
  | 'mixing'
  | 'waiting_confirmations'
  | 'not_enough_funds'
  | 'no_masternodes'
  | 'rpc_mode'
  | 'locked'
  | 'error'

export interface CoinJoinSettings {
  walletId: string
  enabled: boolean
  targetRounds: number
  targetAmountDuffs: bigint
  multiSession: boolean
  parallelSessions: number
  denominationCap: number
  denominationGoal: number
  saltHex: string
  updatedAt: number
}

export interface CoinJoinSettingsPatch {
  enabled?: boolean
  targetRounds?: number
  targetAmountDuffs?: bigint
  multiSession?: boolean
  parallelSessions?: number
  denominationCap?: number
  denominationGoal?: number
}

export interface CoinJoinSettingsRow {
  wallet_id: string
  enabled: number | boolean
  target_rounds: number
  target_amount_duffs: string
  multi_session: number | boolean
  parallel_sessions: number
  denomination_cap: number
  denomination_goal: number
  salt_hex: string
  updated_at: number
}

export interface CoinJoinUtxoRound {
  walletId: string
  txid: string
  vout: number
  denominationDuffs: bigint
  rounds: number
  isCollateral: boolean
  updatedAt: number
}

export interface CoinJoinUtxoRoundRow {
  wallet_id: string
  txid: string
  vout: number
  denomination_duffs: string
  rounds: number
  is_collateral: number | boolean
  updated_at: number
}

export interface CoinJoinProgressInputs {
  balanceDuffs: bigint
  anonymizableDuffs: bigint
  anonymizedDuffs: bigint
  denominatedDuffs: bigint
  normalizedAnonymizedDuffs: bigint
  rounds: number
  targetDash: number
}

export interface CoinJoinProgress {
  overallPercent: number
  denominatedPercent: number
  partiallyMixedPercent: number
  mixedPercent: number
  maxToAnonymizeDuffs: bigint
}

export interface CoinJoinSessionInfo {
  sessionId: number
  proTxHash: string
  service: string | null
  denominationDuffs: bigint | null
  state: CoinJoinPoolState
  entries: number
  round: number
  lastMessage: CoinJoinPoolMessage | null
  updatedAt: number
}

export interface CoinJoinBalances {
  totalDuffs: bigint
  anonymizableDuffs: bigint
  mixedDuffs: bigint
  partiallyMixedDuffs: bigint
  denominatedDuffs: bigint
  unmixedDuffs: bigint
  collateralDuffs: bigint
  normalizedAnonymizedDuffs: bigint
}

export interface CoinJoinStatus {
  walletId: string
  state: CoinJoinState
  statusMessage: string
  connectionMode: 'p2p' | 'rpc'
  unlockedForMixing: boolean
  minimumBalanceDuffs: bigint
  minimumBalanceMet: boolean
  progress: CoinJoinProgress
  averageRounds: number
  balances: CoinJoinBalances
  queueSize: number
  submittedDenominations: bigint[]
  sessions: CoinJoinSessionInfo[]
  settings: CoinJoinSettings
  lastError: string | null
}

export interface MixedUtxo extends SelectableUtxo {
  denominationDuffs: bigint
  rounds: number
  isFullyMixed: boolean
  isCollateral: boolean
}

export interface CoinJoinTally {
  amountDuffs: bigint
  inputs: number
}

export interface CoinJoinTxPlan {
  outputs: bigint[]
  changeDuffs: bigint | null
  feeDuffs: bigint
  invalid: boolean
}

export interface CoinJoinSweepChunk {
  coins: number[]
  amountDuffs: bigint
  feeDuffs: bigint
}

export interface MixedCoinSelectionResult {
  inputs: MixedUtxo[]
  inputTotalDuffs: bigint
  baseFeeDuffs: bigint
  leftoverFeeDuffs: bigint
  totalFeeDuffs: bigint
  privacyWarning: boolean
}
