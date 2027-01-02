import { MasternodesTab, NodeSegment } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'

export const MASTERNODES_ROUTE = '/masternodes'

export const MASTERNODE_PARAMS = {
  tab: 'tab',
  segment: 'segment',
  node: 'node',
  register: 'register',
  participate: 'participate',
} as const

export const MASTERNODES_TAB_LABELS: Record<MasternodesTab, string> = {
  [MasternodesTab.Overview]: 'Overview',
  [MasternodesTab.Nodes]: 'Regular',
  [MasternodesTab.Shared]: 'Shared',
}

export const MASTERNODES_HEADER_COPY = {
  subtitle: 'Manage your personal or shared masternodes. Register a new masternode right in the wallet or import an existing one.',
  importButton: 'Import',
  registerButton: 'Register',
  participateButton: 'Participate',
  totalStakeLabel: 'Total Stake:',
} as const

export const MASTERNODES_PAGE_SIZE = 50
export const MASTERNODE_CACHE_NAMESPACE = 'masternodes'
export const MASTERNODE_STATS_NAMESPACE = 'masternode-stats'
export const MASTERNODE_HISTORY_NAMESPACE = 'masternode-history'
export const MASTERNODE_IMPORTED_KEYS_NAMESPACE = 'masternode-imported-keys'
export const MASTERNODE_UNMATCHED_KEYS_NAMESPACE = 'masternode-unmatched-keys'
export const MASTERNODE_COLLATERALS_NAMESPACE = 'masternode-collaterals'
export const MASTERNODE_LOAD_ERROR = 'Failed to load masternodes'
export const MASTERNODE_STATS_LOAD_ERROR = 'Failed to load masternode stats'
export const MASTERNODE_HISTORY_LOAD_ERROR = 'Failed to load masternode history'
export const MASTERNODE_IMPORTED_KEYS_ERROR = 'Failed to load imported masternode keys'
export const MASTERNODE_UNMATCHED_KEYS_ERROR = 'Failed to load unmatched imported masternode keys'
export const MASTERNODE_REFRESH_MS = 15_000
export const MASTERNODE_STATS_REFRESH_MS = 60_000
export const UNIX_SECOND_MS = 1_000

export const ENABLED_MASTERNODE_STATUS = 'ENABLED'
export const POSE_BANNED_MASTERNODE_STATUS = 'POSE_BANNED'
export const REGISTERING_MASTERNODE_STATUS = 'REGISTERING'
export const DISSOLVING_MASTERNODE_STATUS = 'DISSOLVING'
export const DISSOLVED_MASTERNODE_STATUS = 'DISSOLVED'
export const UNKNOWN_MASTERNODE_STATUS = 'Unknown'

export const MASTERNODE_STATUS_PILLS = new Map([
  [ENABLED_MASTERNODE_STATUS, { tone: StatusPillTone.Success, label: 'Active' }],
  [POSE_BANNED_MASTERNODE_STATUS, { tone: StatusPillTone.Danger, label: 'PoSe Ban' }],
  [REGISTERING_MASTERNODE_STATUS, { tone: StatusPillTone.Warning, label: 'Registering' }],
  [DISSOLVING_MASTERNODE_STATUS, { tone: StatusPillTone.Warning, label: 'Dissolving' }],
  [DISSOLVED_MASTERNODE_STATUS, { tone: StatusPillTone.Inactive, label: 'Dissolved' }],
])

export const MASTERNODE_STATUS_PILL_CLASSES = {
  [ENABLED_MASTERNODE_STATUS]: 'bg-[#4fc24f]/12 text-[#4fc24f] dark:bg-dash-mint/12 dark:text-dash-mint',
  [POSE_BANNED_MASTERNODE_STATUS]: 'bg-[#cd2e00]/12 text-[#cd2e00] dark:bg-[#ff6c47]/12 dark:text-[#ff6c47]',
  [REGISTERING_MASTERNODE_STATUS]: 'bg-dash-orange/12 text-dash-orange',
  [DISSOLVING_MASTERNODE_STATUS]: 'bg-dash-orange/12 text-dash-orange',
  [DISSOLVED_MASTERNODE_STATUS]: 'bg-[#cd2e00]/12 text-[#cd2e00] dark:bg-[#ff6c47]/12 dark:text-[#ff6c47]',
  default: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue/65 dark:bg-white/10 dark:text-white/65',
} as const
export const PENDING_MASTERNODES_STORAGE_PREFIX = 'masternodes.pending'
export const PENDING_MASTERNODE_TTL_MS = 24 * 60 * 60 * 1000
export const PENDING_DISSOLVES_STORAGE_PREFIX = 'masternodes.pendingDissolve'
export const PENDING_DISSOLVE_TTL_MS = 6 * 60 * 60 * 1000
export const REGULAR_MASTERNODE_TYPE = 'Regular'
export const EVO_MASTERNODE_TYPE = 'Evo'
export const MASTERNODE_TYPE_PILL_CLASSES = {
  [EVO_MASTERNODE_TYPE]: 'bg-dash-brand/8 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint',
  default: 'bg-dash-primary-dark-blue/4 text-dash-primary-dark-blue dark:bg-white/8 dark:text-white',
} as const
export const UNKNOWN_MASTERNODE_TYPE = 'Unknown'
export const UNASSIGNED_SERVICE_ADDRESS = '0.0.0.0:0'
export const PUBLIC_IPV4_SAMPLE = '45.67.89.10'
export const NON_ROUTABLE_IPV4_PREFIXES: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['255.255.255.255', 32],
]
export const SHARE_BASIS_POINTS = 10_000n
export const SHARE_BASIS_DIVISOR = 10_000
export const SHARE_PERCENT_SCALE = 100

export const MASTERNODE_COLLATERAL_DUFFS = {
  Regular: 100_000_000_000n,
  Evo: 400_000_000_000n,
} as const

export const MASTERNODE_VOTE_WEIGHT: Record<string, number> = {
  Regular: 1,
  Evo: 4,
}

export const MAX_OPERATOR_REWARD_BPS = 10_000
export const PROREG_DUST_THRESHOLD_DUFFS = 546n
export const PROREG_MIN_RELAY_FEE_DUFFS = 1000n
export const PROREG_SEQUENCE_FINAL = 0xffffffff
export const MAINNET_CORE_PORT = 9999
export const MAINNET_PLATFORM_P2P_PORT = 26656
export const MAINNET_PLATFORM_HTTP_PORT = 443
export const TESTNET_DEFAULT_CORE_PORT = 19999
export const TESTNET_DEFAULT_PLATFORM_P2P_PORT = 36656
export const TESTNET_DEFAULT_PLATFORM_HTTP_PORT = 1443

export const NODE_SEGMENT_LABELS: Record<NodeSegment, string> = {
  [NodeSegment.All]: 'All',
  [NodeSegment.Active]: 'Active',
  [NodeSegment.Banned]: 'Banned',
}
