import type {Message, Peer} from 'dash-core-p2p'
import type {PoolService} from '../net/PoolService'
import type {ChainStore} from '../store/ChainStore'
import type {SyncServiceEvents} from './sync'

export interface GovernanceOptions {
  // Read on every call, like the masternode list's: pool and chain.db outlive each other.
  pool: () => PoolService | null
  chain: () => ChainStore | null
  events: Pick<SyncServiceEvents, 'proposals' | 'proposalVotes' | 'voteRelayed' | 'govObjRelayed'>
}

export type InventoryMessage = Message & {inventory?: Array<{type: number; hash: Uint8Array}>}

// A vote of ours on its way out: the peers that asked for it, those then asked
// to serve it back, and those that did.
export interface RelayedVote {
  payload: Uint8Array
  peers: Set<Peer>
  askedBack: Set<Peer>
  accepted: Set<Peer>
}

export interface RelayedGovObj {
  payload: Uint8Array
  peers: Set<Peer>
  askedBack: Set<Peer>
  accepted: Set<Peer>
}
