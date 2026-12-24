export type P2PCoinJoinPoolState =
  | 'idle'
  | 'queue'
  | 'accepting_entries'
  | 'signing'
  | 'error'

export type P2PCoinJoinPoolMessage =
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

export type P2PCoinJoinStatusUpdateKind = 'rejected' | 'accepted'

export interface P2PCoinJoinAccept {
  denom: number
  collateralTx: Uint8Array
  flags: number
}

export interface P2PCoinJoinQueue {
  denom: number
  proTxHash: Uint8Array
  time: bigint
  ready: boolean
  signature: Uint8Array
}

export interface P2PCoinJoinEntry {
  inputs: Uint8Array[]
  collateralTx: Uint8Array
  outputs: Uint8Array[]
}

export interface P2PCoinJoinStatusUpdate {
  sessionId: number
  state: P2PCoinJoinPoolState
  kind: P2PCoinJoinStatusUpdateKind
  message: P2PCoinJoinPoolMessage
}

export interface P2PCoinJoinFinalTx {
  sessionId: number
  txBytes: Uint8Array
}

export interface P2PCoinJoinComplete {
  sessionId: number
  message: P2PCoinJoinPoolMessage
}

export interface P2PCoinJoinBroadcastTx {
  txBytes: Uint8Array
  proTxHash: Uint8Array
  signature: Uint8Array
  sigTime: bigint
}

export interface P2PCoinJoinSessionSnapshot {
  sessionId: number
  proTxHash: string
  service: string | null
  denominationDuffs: bigint | null
  state: P2PCoinJoinPoolState
  entries: number
  round: number
  lastMessage: P2PCoinJoinPoolMessage | null
  updatedAt: number
}

export interface P2PCoinJoinRunnerStatus {
  walletId: string | null
  active: boolean
  queueSize: number
  submittedDenominations: bigint[]
  sessions: P2PCoinJoinSessionSnapshot[]
  lastError: string | null
}

export interface P2PCoinJoinSignRequest {
  requestId: string
  walletId: string
  sessionId: number
  proTxHash: string
  txBytes: Uint8Array
}

export interface P2PCoinJoinStartConfig {
  walletId: string
  targetRounds: number
  multiSession: boolean
  parallelSessions: number
  denominations: bigint[]
}
