import type {PeerInfo} from '../../p2p/types/pool'

export interface ConnectedPeer extends PeerInfo {
  countryCode: string | null
}
