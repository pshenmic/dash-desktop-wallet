import {VoteOutcome as VoteOutcomeCode} from 'dash-core-sdk'
import {VoteOutcome} from '../types/Governance'
import {MasternodeType, RevocationReason} from '../types/Masternode'
import {Network} from '../types/Network'

export const SEQUENCE_FINAL = 0xffffffff

export const DUFFS_PER_DASH = 100_000_000n

export const DUST_THRESHOLD_DUFFS = 546n

export const MASTERNODE_COLLATERAL_DUFFS: Record<MasternodeType, bigint> = {Regular: 1_000n * DUFFS_PER_DASH, Evo: 4_000n * DUFFS_PER_DASH}
// nType of a ProTx.
export const MASTERNODE_TYPE_CODE: Record<MasternodeType, number> = {Regular: 0, Evo: 1}
// Core's shared_sign reports this when a registration has no early-exit cost.
export const SHARED_REGISTRATION_NO_PENALTY_WARNING =
  'This registration has no early-exit penalty: any participant can dissolve without cost beyond the transaction fee.'
// Dashscan's names for the transaction type field in the high 16 bits of the raw header.
export const CORE_TRANSACTION_TYPE_NAMES: Record<number, string> = {
  0: 'CLASSIC',
  1: 'PROVIDER_REGISTRATION',
  2: 'PROVIDER_UPDATE_SERVICE',
  3: 'PROVIDER_UPDATE_REGISTRAR',
  4: 'PROVIDER_UPDATE_REVOCATION',
  5: 'COINBASE',
  6: 'QUORUM_COMMITMENT',
  7: 'MASTERNODE_HARD_FORK_SIGNAL',
  8: 'ASSET_LOCK',
  9: 'ASSET_UNLOCK',
  10: 'PROVIDER_DISSOLVE',
  11: 'PROVIDER_UPDATE_SHARE',
  12: 'PROVIDER_UPDATE_SHARED_REGISTRAR',
}
// Basic-scheme BLS. Valid before and after v24; v3 (ExtNetInfo) only after it.
export const PROTX_VERSION = 2
export const PRO_DIS_TX_VERSION = 1
export const EMPTY_COMPACT_SIGNATURE_HEX = '00'.repeat(65)
// 100%, in the hundredths of a percent ProRegTx carries.
export const MAX_OPERATOR_REWARD = 10_000
// Core's mainnet ports. A mainnet masternode serves on exactly these; on any
// other network none of its ports may be the mainnet Core port.
export const MAINNET_CORE_PORT = 9999
export const MAINNET_PLATFORM_P2P_PORT = 26656
export const MAINNET_PLATFORM_HTTP_PORT = 443
// What CNetAddr::IsRoutable refuses (RFC 1918, 2544, 3927, 5737, 6598, local),
// as [network, prefix bits], plus the broadcast address IsValid refuses.
export const NON_ROUTABLE_IPV4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['255.255.255.255', 32],
]
export const REVOCATION_REASON_CODE: Record<RevocationReason, number> = {notSpecified: 0, termination: 1, compromisedKeys: 2, changeOfKeys: 3}

// The renderer's vote outcomes as Core's codes.
export const VOTE_OUTCOME_CODE: Record<VoteOutcome, VoteOutcomeCode> = {yes: VoteOutcomeCode.YES, no: VoteOutcomeCode.NO, abstain: VoteOutcomeCode.ABSTAIN}
export const MASTERNODE_VOTE_WEIGHT: Record<MasternodeType, number> = {Regular: 1, Evo: 4}
// Core's GOVERNANCE_UPDATE_MIN: a node's next vote on an object within it is dropped.
export const GOVERNANCE_UPDATE_MIN_SECONDS = 60 * 60
// Both lists' status for a PoSe-banned node, which Core's wallet refuses to vote with.
export const POSE_BANNED_STATUS = 'POSE_BANNED'
// What a stored node shows as until this run's list answers. Not a Core status.
export const UNKNOWN_MASTERNODE_STATUS = 'Unknown'
export const UNKNOWN_MASTERNODE_TYPE = 'Unknown'
// A locally seen shared registration before the network list carries its share table.
export const REGISTERING_MASTERNODE_STATUS = 'REGISTERING'
// One superblock cycle (nSuperblockCycle × the 2.5-minute target). A proposal
// that ended before the current cycle began can be paid by no superblock left.
export const SUPERBLOCK_CYCLE_SECONDS: Record<Network, number> = {mainnet: 16_616 * 150, testnet: 24 * 150}

// Not consensus: a standard transaction may not exceed 100 kB, and at 34 bytes
// per output this keeps a send well inside what peers relay.
export const MAX_CORE_RECIPIENTS = 1_000

export const ASSET_LOCK_PAYLOAD_BYTES = 37

// A coinbase input names no parent transaction.
export const COINBASE_PREV_TXID = '0'.repeat(64)

export const REBROADCAST_INTERVAL_MS = 60_000

// Dash has no reject message, so nothing ever says a pending tx died.
export const PENDING_TX_TTL_MS = 60 * 60 * 1000

// Transactions per prev-out resolution page, and how many of the DAPI reads
// behind a page run at once. A page is a step of the walk, not a cap on it.
export const PREVOUT_RESOLVE_BATCH = 50
export const PREVOUT_RESOLVE_CONCURRENCY = 5

// The instant lock usually arrives within seconds; the chain-lock fallback can
// take minutes, hence the generous timeout.
export const IDENTITY_LOCK_TIMEOUT_MS = 15 * 60 * 1000

// Backstop on the clsig wait in the chain-lock fallback. The lock pool wakes
// that loop, so this covers the two cases the pool cannot: no peers, and DAPI
// still reporting a transaction unlocked that our pool already saw locked —
// where waiting for the *next* clsig would cost a whole block interval.
export const CHAIN_LOCK_BACKSTOP_MS = 45 * 1000

// How long getConnectedPeers waits for the utility process to answer. The reply is a
// synchronous read off the pools, so anything near this means the child is
// wedged and an empty list beats a hung IPC call.
export const PEER_INFO_TIMEOUT_MS = 2_500

// How long a peer probe waits for the utility process. Each dial there is
// already bounded, so this is headroom over that bound rather than the dial
// budget: it fires only for a child that never answers at all.
export const PEER_PROBE_REPLY_TIMEOUT_MS = 10_000

// Sweeps expired entries out of the isdlock watch set. The rebroadcast loop
// does this too, but only runs in p2p mode, so without it an rpc-mode wallet
// keeps the worker fetching isdlocks nobody is waiting on.
export const LOCK_WATCH_SWEEP_INTERVAL_MS = 5 * 60 * 1000

// Outlives the asset-lock timeout above, so an arm never expires under a live
// waiter. Past it nothing is waiting and staying armed only makes the worker
// fetch isdlock objects it will discard.
export const LOCK_WATCH_TTL_MS = 20 * 60 * 1000

// How long a locally-broadcast spend suppresses its inputs in rpc mode.
// Dashscan lists an outpoint as unspent until it indexes the spending
// transaction, and an rpc-mode wallet never applies blocks — so without a
// cutoff a transaction that died would hide its inputs from selection for good.
export const PENDING_SPEND_TTL_MS = 10 * 60 * 1000
