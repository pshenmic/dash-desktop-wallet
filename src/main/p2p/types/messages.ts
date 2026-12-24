import {LogLevel} from '../../src/types/Log'
import {Network} from '../../src/types/Network'
import {GovernanceVote, Proposal} from '../../src/types/Governance'
import {NetworkMasternode} from '../../src/types/Masternode'
import {BroadcastPolicyOverrides, BroadcastResult} from './broadcast'
import {P2PCoinJoinPoolMessage, P2PCoinJoinRunnerStatus, P2PCoinJoinSignRequest, P2PCoinJoinStartConfig} from './coinjoin'
import {PeerInfo, PeerOverrides, PeerProbeResult, DetailedPeerInfo} from './pool'
import {AppliedBlock, AppliedTx, GapExhausted, UnconfirmedInputOutpoint, WalletSyncStatus, WalletSyncUtxo, WatchAddress} from './walletSync'

// IPC envelopes between the main process and the p2p utility process. P2P* is
// the envelope; the payload keeps its consumer-side name (WalletSync* /
// Applied*) because SQL writes and renderer code use those types too.

// ── Commands (main -> utility) ──────────────────────────────────────────────

export interface P2PStartMessage {
  type: 'start'
  network: Network
  walletId: string
  chainDbPath: string
  watchAddresses: WatchAddress[]
  // BIP-44 lookahead. The worker holds the scan once fewer than this many
  // unused addresses remain above the highest used index on either chain.
  gapLimit: number
  birthdayHeight?: number
  // Shipped in the command rather than read by the worker, so the utility
  // process never touches wallet-scoped storage — SQL stays the source of truth.
  seedUtxos: WalletSyncUtxo[]
  unconfirmedInputOutpoints: UnconfirmedInputOutpoint[]
  // null = never synced. Worker resumes from max(birthday, cfilterCursor + 1).
  cfilterCursor: number | null
  // The wallet's masternodes the scan already follows from registration, so a
  // payout change in a block scanned before discovery runs again is still matched.
  watchedProviders: string[]
  peerOverrides?: PeerOverrides
}

// Lock pool only — no chain.db, no header/cfilter sync. What an rpc-mode wallet
// runs: it needs locks for asset-lock funding but must not download the chain.
// `start` is a superset and brings the same core up.
export interface P2PListenMessage {
  type: 'listen'
  network: Network
  // Present so the lock pool can match mempool txs paying us. Absent leaves the
  // pool doing lock watching and broadcast only.
  walletId?: string
  watchAddresses?: WatchAddress[]
  peerOverrides?: PeerOverrides
}

export interface P2PStopMessage {
  type: 'stop'
}

export interface P2PAddWatchAddressesMessage {
  type: 'addWatchAddresses'
  walletId: string
  addresses: WatchAddress[]
  // Rewinds the cfilter cursor so historical filters re-match the new
  // addresses. Main picks the height — the worker does not decide.
  rewindToHeight?: number
}

// Display-order proTxHashes whose ProUpRegTx the scan should match. A rewind
// height catches up on a node's history from its registration.
export interface P2PWatchProvidersMessage {
  type: 'watchProviders'
  walletId: string
  proTxHashes: string[]
  rewindToHeight?: number
}

// requestId is echoed back in P2PBroadcastResultMessage so concurrent
// broadcasts can be correlated. `policy` overrides individual BROADCAST_POLICY
// defaults — an asset lock waits for its lock where an ordinary send returns on
// peer acks.
export interface P2PBroadcastMessage {
  type: 'broadcast'
  requestId: string
  txHex: string
  policy?: BroadcastPolicyOverrides
}

// Which txids to watch for an isdlock. The worker only fetches isdlock objects
// while this set is non-empty — they are high-volume to over-fetch.
//
// 'add' exists because the periodic 'replace' derives its set from SQL, which
// does not yet know about a txid armed moments earlier by a broadcast.
export interface P2PWatchTxsMessage {
  type: 'watchTxs'
  mode: 'add' | 'replace'
  txids: string[]
}

// Applied to whichever pools are up and kept for the ones built later. Sent on
// its own rather than through peerOverrides because a ban must not rebuild a
// running pool.
export interface P2PBanPeersMessage {
  type: 'banPeers'
  banned: string[]
}

// requestId is echoed back in P2PPeersMessage. Read straight off the pools, so
// it answers in whatever state the session is in — including none.
export interface P2PGetConnectedPeersMessage {
  type: 'getConnectedPeers'
  requestId: string
}

export interface P2PGetDetailedPeersMessage {
  type: 'getDetailedPeers'
  requestId: string
}

export interface P2PRotatePeersMessage {
  type: 'rotatePeers'
  requestId: string
}

export interface P2PRescanFromHeightMessage {
  type: 'rescanFromHeight'
  walletId: string
  fromHeight: number
}

export interface P2PCancelRescanMessage {
  type: 'cancelRescan'
  walletId: string
}

// requestId is echoed back in P2PPeerProbeMessage. Carries its own network:
// the entry is being checked before it is pinned, so the answer must not depend
// on which network a session happens to be running.
export interface P2PProbePeerMessage {
  type: 'probePeer'
  requestId: string
  network: Network
  peer: string
}

// Answers P2PChainRewoundMessage. The worker's scan stays held until it lands.
export interface P2PReseedUtxosMessage {
  type: 'reseedUtxos'
  walletId: string
  utxos: WalletSyncUtxo[]
  unconfirmedInputOutpoints: UnconfirmedInputOutpoint[]
}

// Mirrors the user's log-level preference into the child, which keeps its own
// threshold so suppressed lines never cross the pipe.
export interface P2PSetLogLevelMessage {
  type: 'setLogLevel'
  level: LogLevel
}

// A fresh full list now rather than at the hourly refresh: main asks when a
// node it lists is missing from a list asked for before it first saw the node.
export interface P2PRefreshMasternodesMessage {
  type: 'refreshMasternodes'
}

// Answered at once from chain.db with `proposals`; peers are asked at most hourly.
export interface P2PSyncProposalsMessage {
  type: 'syncProposals'
}

// The same for one proposal's votes, answered with `proposalVotes`.
export interface P2PSyncProposalVotesMessage {
  type: 'syncProposalVotes'
  proposalHash: string
}

// A signed govobjvote, announced on the lock pool; answered with `voteRelayed`.
export interface P2PRelayVoteMessage {
  type: 'relayVote'
  requestId: string
  vote: Uint8Array
}

export interface P2PRelayGovObjMessage {
  type: 'relayGovObj'
  requestId: string
  govObj: Uint8Array
}

export interface P2PCoinJoinStartMessage {
  type: 'coinJoinStart'
  config: P2PCoinJoinStartConfig
}

export interface P2PCoinJoinStopMessage {
  type: 'coinJoinStop'
  walletId?: string
}

export interface P2PCoinJoinSignedInputsMessage {
  type: 'coinJoinSignedInputs'
  requestId: string
  signedInputs: Uint8Array[]
}

export type P2PCommand =
  | P2PStartMessage
  | P2PListenMessage
  | P2PStopMessage
  | P2PAddWatchAddressesMessage
  | P2PWatchProvidersMessage
  | P2PBroadcastMessage
  | P2PWatchTxsMessage
  | P2PReseedUtxosMessage
  | P2PSetLogLevelMessage
  | P2PGetConnectedPeersMessage
  | P2PGetDetailedPeersMessage
  | P2PRotatePeersMessage
  | P2PRescanFromHeightMessage
  | P2PCancelRescanMessage
  | P2PBanPeersMessage
  | P2PProbePeerMessage
  | P2PRefreshMasternodesMessage
  | P2PSyncProposalsMessage
  | P2PSyncProposalVotesMessage
  | P2PRelayVoteMessage
  | P2PRelayGovObjMessage
  | P2PCoinJoinStartMessage
  | P2PCoinJoinStopMessage
  | P2PCoinJoinSignedInputsMessage

// ── Events (utility -> main) ────────────────────────────────────────────────

export interface P2PStatusMessage {
  type: 'status'
  status: WalletSyncStatus
}

export interface P2PBlockAppliedMessage {
  type: 'blockApplied'
  block: AppliedBlock
}

// Resume marker only, no tx data — the scan tip moved past unmatched blocks.
export interface P2PCursorAdvancedMessage {
  type: 'cursorAdvanced'
  walletId: string
  height: number
}

// The worker's echo of an addWatchAddresses rewind. Main resets the cursor
// before sending the command, but a cursorAdvanced already emitted by the
// worker can land after that reset and MAX the cursor back up; this echo
// shares the worker's ordered event channel, so it arrives after every
// pre-rewind advance and re-applies the rewind on top of them.
export interface P2PCursorResetMessage {
  type: 'cursorReset'
  walletId: string
  height: number
}

// The scan is held until main answers with addWatchAddresses. Nothing resumes
// it on a timer — a silent resume would scan blocks against a watch set already
// known to be short.
export interface P2PGapExhaustedMessage {
  type: 'gapExhausted'
  gap: GapExhausted
}

export interface P2PErrorMessage {
  type: 'error'
  message: string
}

// ok=false still carries whatever partial state the session accumulated before
// giving up.
export interface P2PBroadcastResultMessage {
  type: 'broadcastResult'
  requestId: string
  ok: boolean
  result: BroadcastResult
  errorMessage: string | null
}

export interface P2PPeersMessage {
  type: 'peers'
  requestId: string
  peers: PeerInfo[]
}

export interface P2PDetailedPeersMessage {
  type: 'detailedPeers'
  requestId: string
  peers: DetailedPeerInfo[]
}

export interface P2PRotatePeersResultMessage {
  type: 'rotatePeersResult'
  requestId: string
  droppedCount: number
}

export interface P2PRescanProgressMessage {
  type: 'rescanProgress'
  walletId: string
  active: boolean
  fromHeight: number
  currentHeight: number | null
  targetHeight: number | null
  startedAt: number | null
}

export interface P2PPeerProbeMessage {
  type: 'peerProbe'
  requestId: string
  result: PeerProbeResult
}

// A DIP-24 InstantSend lock — irreversibly final before the tx is even mined.
export interface P2PTxInstantLockedMessage {
  type: 'txInstantLocked'
  txid: string
  // Reused to build an InstantAssetLockProof for shield / asset-lock funding
  // without depending on DAPI islock delivery.
  islockHex: string
}

// Every tx in blocks at or below `height` is irreversible.
export interface P2PChainLockedMessage {
  type: 'chainLocked'
  network: Network
  height: number
}

export interface P2PEvonodeDapiUrlsMessage {
  type: 'evonodeDapiUrls'
  network: Network
  dapiUrls: string[]
}

// Public keys of every active quorum by `llmqType:quorumHash`, proven against our
// header chain at its tip; empty once that chain closes.
export interface P2PPlatformQuorumsMessage {
  type: 'platformQuorums'
  network: Network
  keys: Map<string, Uint8Array>
}

// The whole list, proven against our header chain, each node joined with its
// indexed registration. Sent once every registration it needs has been read.
export interface P2PMasternodeListMessage {
  type: 'masternodeList'
  network: Network
  masternodes: NetworkMasternode[]
}

// Every node of a list its coinbase's merkleRootMNList covers, in both modes: which
// nodes exist, not whose. askedAt is when it was asked for, 0 if it was not.
export interface P2PListedMasternodesMessage {
  type: 'listedMasternodes'
  network: Network
  proTxHashes: string[]
  askedAt: number
  v24Active: boolean
}

// Every stored proposal still in its payment window, as govsync delivered it.
export interface P2PProposalsMessage {
  type: 'proposals'
  network: Network
  proposals: Proposal[]
}

// Every vote held for one proposal, each with the address its signature recovers to.
export interface P2PProposalVotesMessage {
  type: 'proposalVotes'
  network: Network
  proposalHash: string
  votes: GovernanceVote[]
}

// peers is how many asked for the vote after it was announced, accepted how
// many of them served it back.
export interface P2PVoteRelayedMessage {
  type: 'voteRelayed'
  requestId: string
  peers: number
  accepted: number
  errorMessage: string | null
}

export interface P2PGovObjRelayedMessage {
  type: 'govObjRelayed'
  requestId: string
  peers: number
  accepted: number
  errorMessage: string | null
}

export interface P2PCoinJoinStatusMessage {
  type: 'coinJoinStatus'
  status: P2PCoinJoinRunnerStatus
}

export interface P2PCoinJoinSignRequestMessage {
  type: 'coinJoinSignRequest'
  request: P2PCoinJoinSignRequest
}

export interface P2PCoinJoinCompleteMessage {
  type: 'coinJoinComplete'
  walletId: string
  sessionId: number
  message: P2PCoinJoinPoolMessage
}

// A mempool tx paying one of our addresses, seen on the lock pool before any
// block carries it. Recorded unconfirmed; its isdlock is what makes it final.
export interface P2PIncomingTxMessage {
  type: 'incomingTx'
  walletId: string
  tx: AppliedTx
}

// Blocks above `height` were orphaned. Main un-confirms their transactions and
// answers with reseedUtxos.
export interface P2PChainRewoundMessage {
  type: 'chainRewound'
  walletId: string
  height: number
}

export type P2PEvent =
  | P2PStatusMessage
  | P2PBlockAppliedMessage
  | P2PCursorAdvancedMessage
  | P2PCursorResetMessage
  | P2PGapExhaustedMessage
  | P2PErrorMessage
  | P2PBroadcastResultMessage
  | P2PPeersMessage
  | P2PDetailedPeersMessage
  | P2PRotatePeersResultMessage
  | P2PRescanProgressMessage
  | P2PPeerProbeMessage
  | P2PTxInstantLockedMessage
  | P2PChainLockedMessage
  | P2PEvonodeDapiUrlsMessage
  | P2PPlatformQuorumsMessage
  | P2PChainRewoundMessage
  | P2PIncomingTxMessage
  | P2PMasternodeListMessage
  | P2PListedMasternodesMessage
  | P2PProposalsMessage
  | P2PProposalVotesMessage
  | P2PVoteRelayedMessage
  | P2PGovObjRelayedMessage
  | P2PCoinJoinStatusMessage
  | P2PCoinJoinSignRequestMessage
  | P2PCoinJoinCompleteMessage
