import type {Network} from '../types/Network'
import type {NodeWarningCode} from '../types/WalletRepair'

export const DASH_BLOCK_TIME_SECS = 150

export const DEFAULT_PROTOCOL_VERSION = 70233

export const SYNC_STALL_THRESHOLD_MS = 120_000

export const RESCAN_SAFETY_MARGIN_SECS = 7 * 24 * 60 * 60

export const MAX_BLOCK_HEIGHT = 0xffff_ffff

export const NODE_INFO_DAPI_TIMEOUT_MS = 2_000

export const DEFAULT_BIRTH_HEIGHT: Record<Network, number> = {
  mainnet: 1,
  testnet: 1,
}

export const BLOCK_CHECKPOINTS: Record<Network, ReadonlyArray<{height: number; time: number}>> = {
  mainnet: [
    {height: 1, time: 1390103681},
    {height: 500_000, time: 1465850400},
    {height: 1_000_000, time: 1546992000},
    {height: 1_500_000, time: 1625097600},
    {height: 2_000_000, time: 1704067200},
    {height: 2_200_000, time: 1735689600},
  ],
  testnet: [
    {height: 1, time: 1398712771},
    {height: 500_000, time: 1609459200},
    {height: 1_000_000, time: 1688169600},
    {height: 1_200_000, time: 1719792000},
    {height: 1_350_000, time: 1743465600},
  ],
}

export const WARNING_SEVERITY_ORDER: ReadonlyArray<NodeWarningCode> = [
  'noPeers',
  'syncStalled',
  'platformContextUnavailable',
  'prereleaseBuild',
]

export const ENABLED_MASTERNODE_STATUS = 'ENABLED'
