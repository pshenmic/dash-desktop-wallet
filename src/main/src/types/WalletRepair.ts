import type {WalletSyncPhase} from '../../p2p/types/walletSync'
import type {PeerMode} from '../../p2p/types/pool'
import type {Network} from './Network'

export type {DetailedPeerInfo} from '../../p2p/types/pool'

export type NodeWarningCode =
  | 'syncStalled'
  | 'noPeers'
  | 'platformContextUnavailable'
  | 'prereleaseBuild'

export interface NodeWarning {
  code: NodeWarningCode
  message: string
}

export interface MasternodeCounts {
  total: number
  enabled: number
}

export type RescanStart =
  | {kind: 'birth'}
  | {kind: 'genesis'}
  | {kind: 'height'; height: number}

export interface RescanState {
  walletId: string
  active: boolean
  fromHeight: number
  currentHeight: number | null
  targetHeight: number | null
  startedAt: number | null
}

export interface NodeInfoPlatformSnapshot {
  activeDapiUrls: string[]
  platformQuorumCount: number
  platformStatus: 'ready' | 'warming' | 'unavailable'
}

export interface CoreNodeInfo {
  appVersion: string
  electronVersion: string
  chromeVersion: string
  nodeVersion: string
  protocolVersion: number
  userAgent: string
  network: Network
  connectionType: 'p2p' | 'rpc'
  peerMode: PeerMode | null
  dataDir: string
  startupTime: number
  connectionsIn: number
  connectionsOut: number
  lockPeerCount: number
  filterCapablePeerCount: number
  syncPhase: WalletSyncPhase
  tipHeight: number | null
  tipHash: string | null
  estimatedChainHeight: number | null
  cfheadersHeight: number | null
  cfilterScanHeight: number | null
  matchedBlocksPending: number
  chainLockHeight: number | null
  masternodes: MasternodeCounts | null
  evonodes: MasternodeCounts | null
  listedMasternodeCount: number | null
  v24Active: boolean | null
  lastError: string | null
}

export interface NodeInfo extends CoreNodeInfo, NodeInfoPlatformSnapshot {
  warnings: NodeWarning[]
  topWarning: NodeWarning | null
}

export interface WarningInputs {
  appVersion: string
  connectionType: 'p2p' | 'rpc'
  syncPhase: WalletSyncPhase
  syncUpdatedAt: number
  nowMs: number
  lockPeerCount: number
  peerCount: number
  platformQuorumCount: number
  platformStatus: 'ready' | 'warming' | 'unavailable'
  lastError: string | null
}

export interface AbandonEligibilityInput {
  blockHeight: number
  instantLocked: boolean
  chainlocked: boolean
  isLocal: boolean | null
}

export interface TipClock {
  height: number | null
  time: number | null
}
