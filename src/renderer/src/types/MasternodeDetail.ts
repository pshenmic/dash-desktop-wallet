import type { MasternodeDto, MasternodeHistoryDto, MasternodeStatsDto, Network } from '@renderer/api/types'

export type NodeHistoryPeriod = '30d' | '60d' | 'all'

export interface NodeHistoryWindow {
  days: number
  startSec: number
  todaySec: number
}

export interface NodeChartRangeOptions {
  period?: NodeHistoryPeriod
  nowMs?: number
}

export type NodeHistoryFilter = 'all' | 'payouts' | 'lifecycle'

export interface ResolvedLastPayout {
  time: number | null
  blockHeight: number | null
  source: 'node' | 'history' | 'none'
}

export interface NodePayoutDatum {
  txid: string
  blockHeight: number
  time: number
  amountDuffs: bigint
  date: Date
  count?: number
}

export interface NodeCumulativeYieldDatum extends NodePayoutDatum {
  cumulativeDuffs: bigint
  yieldPercent: number
}

export interface NodeChartScale {
  min: bigint
  max: bigint
  ticks: bigint[]
}

export interface NodePayoutChartData {
  points: NodePayoutDatum[]
  maxDuffs: bigint
  totalDuffs: bigint
  averageDuffs: bigint
  ticks: bigint[]
}

export interface NodeCumulativeYieldData {
  points: NodeCumulativeYieldDatum[]
  minDuffs: bigint
  maxDuffs: bigint
  totalDuffs: bigint
  totalYieldPercent: number
  collateralDuffs: bigint
  ticks: bigint[]
}

export type NodeHistoryItem =
  | {
    kind: 'payout'
    txid: string
    blockHeight: number
    time: number
    amountDuffs: bigint
    badgeLabel: string
  }
  | {
    kind: 'lifecycle'
    txid: string
    blockHeight: number
    time: number
    type: string
    badgeLabel: string
  }

export interface NodeKpiGridProps {
  node: MasternodeDto
  history: MasternodeHistoryDto | null
  historyLoading: boolean
  stats: MasternodeStatsDto | null
  statsLoading: boolean
  now: number
  walletAddresses: ReadonlySet<string>
}

export interface NodePayoutsChartProps {
  history: MasternodeHistoryDto | null
  loading: boolean
  period: NodeHistoryPeriod
}

export interface NodeCumulativeYieldChartProps {
  node: MasternodeDto
  history: MasternodeHistoryDto | null
  loading: boolean
  period: NodeHistoryPeriod
  walletAddresses: ReadonlySet<string>
}

export interface NodeHistorySectionProps {
  history: MasternodeHistoryDto | null
  loading: boolean
  network: Network | undefined
}
