import type {
  MasternodeDto,
  MasternodeHistoryDto,
  MasternodeStatsDto,
  Network,
  Transaction,
} from '@renderer/api/types'
import type { MasternodesTab } from '@renderer/enums/Masternodes'
import type { NodeCardProps, NodeTableRowProps } from './MasternodeNodes'
import type { NodesTabProps } from './MasternodeScreens'
import type { SharedTabProps } from './SharedRegistration'

export interface MasternodesOverviewProps {
  walletId: string
  onRegister: () => void
  onParticipate: () => void
  onImport: () => void
  onSelectTab: (tab: MasternodesTab) => void
  onOpenNode: (proTxHash: string) => void
}

export interface MasternodesCardContentProps {
  walletId: string
}

export type ActiveNetworkTooltipRowTone = 'active' | 'banned' | 'total' | 'muted'

export interface ActiveNetworkTooltipRow {
  label: string
  value: string
  tone: ActiveNetworkTooltipRowTone
  dividerBefore?: boolean
}

export interface ActiveNetworkTooltipContentProps {
  stats: MasternodeStatsDto | null
}

export interface MasternodesHeroArtProps {
  nodeType: 'Regular' | 'Evo'
}

export interface MasternodesSummaryRowProps {
  label: string
  count: number
  dotClassName: string
  onClick: () => void
}

export interface NodeStakeBreakdown {
  realDuffs: bigint
  trackedDuffs: bigint
  effectiveDuffs: bigint
}

export interface MasternodeWalletSummary {
  soloCount: number
  sharedCount: number
  totalCount: number
  activeCount: number
  bannedCount: number
  watchOnlyCount: number
  soloStakeDuffs: bigint
  sharedStakeDuffs: bigint
  totalStakeDuffs: bigint
  trackedSoloStakeDuffs: bigint
  trackedSharedStakeDuffs: bigint
  trackedStakeDuffs: bigint
  effectiveSoloStakeDuffs: bigint
  effectiveSharedStakeDuffs: bigint
  effectiveStakeDuffs: bigint
  activeEffectiveStakeDuffs: bigint
  isWatchOnlyPortfolio: boolean
}

export interface MasternodePortfolioProjection {
  activeStakeDuffs: bigint
  monthlyDuffs: bigint
  yearlyDuffs: bigint
  blendedApyPercent: number | null
  monthlyDashLabel: string
  monthlyWithUnitLabel: string
  yearlyDashLabel: string
  yearlyWithUnitLabel: string
  apyLabel: string
  yearlyWithApyLabel: string
  compactYearlyWithApyLabel: string
}

export type NextPayoutKind =
  | 'syncing'
  | 'countdown'
  | 'due-soon'
  | 'first-cycle'
  | 'after-confirmation'
  | 'paused'

export interface MasternodeNextPayout {
  kind: NextPayoutKind
  primary: string
  secondary: string
  targetProTxHash: string | null
  estimatedNextTimeSec: number | null
}

export interface ComputeNextPayoutOptions {
  walletAddresses?: ReadonlySet<string>
  labelsByAddress?: ReadonlyMap<string, string>
  lastPaidByProTxHash?: ReadonlyMap<string, number>
}

export type PortfolioRewardsPeriod = '30d' | '90d' | 'all'

export type PortfolioRewardBucketKind = 'day' | 'month'

export type RewardSourceTransaction = Pick<
  Transaction,
  'txid' | 'type' | 'direction' | 'transferAmount' | 'date' | 'blockHeight' | 'address' | 'vout'
>

export interface PortfolioRewardPoint {
  key: string
  kind: PortfolioRewardBucketKind
  startDate: Date
  endDate: Date
  amountDuffs: bigint
  count: number
}

export interface PortfolioRewardsChartData {
  points: PortfolioRewardPoint[]
  totalDuffs: bigint
  totalCount: number
  lifetimeCount: number
  averageDuffs: bigint
  maxDuffs: bigint
  ticks: bigint[]
}

export interface PortfolioRewardsChartProps {
  coreTransactions: ReadonlyArray<RewardSourceTransaction>
  loading: boolean
}

export type MasternodeYieldBucketKey =
  | 'solo-regular'
  | 'solo-evo'
  | 'shared-regular'
  | 'shared-evo'

export interface MasternodeYieldBucket {
  key: MasternodeYieldBucketKey
  label: string
  targetTab: MasternodesTab
  nodeType: 'Regular' | 'Evo'
  isShared: boolean
  nodeCount: number
  activeNodeCount: number
  stakeDuffs: bigint
  activeStakeDuffs: bigint
  apyPercent: number | null
  projectedYearlyDuffs: bigint
  yieldSharePercent: number
  stakeSharePercent: number
  barSharePercent: number
  barClassName: string
  dotClassName: string
}

export interface PortfolioYieldMix {
  buckets: MasternodeYieldBucket[]
  visibleBuckets: MasternodeYieldBucket[]
  totalStakeDuffs: bigint
  totalProjectedYearlyDuffs: bigint
  isWatchOnlyPortfolio: boolean
}

export interface YieldMixCardProps {
  yieldMix: PortfolioYieldMix
  statsLoaded: boolean
  onSelectTab: (tab: MasternodesTab) => void
}

export type TopPortfolioNodeKind = 'earner' | 'contributor'

export interface TopPortfolioNode {
  kind: TopPortfolioNodeKind
  node: MasternodeDto
  title: string
  earnedDuffs: bigint
  payoutCount: number
  projectedYearlyDuffs: bigint
  stakeDuffs: bigint
  apyPercent: number | null
}

export interface PortfolioRewardAttribution {
  earnedByProTxHash: Map<string, bigint>
  countByProTxHash: Map<string, number>
  lastPaidByProTxHash: Map<string, number>
}

export type PortfolioTenureStatus = 'ready' | 'confirming' | 'loading' | 'unavailable'

export interface PortfolioHoldingTenure {
  status: PortfolioTenureStatus
  primary: string
  secondary: string
  sinceMs: number | null
  registeredHeight: number | null
  proTxHash: string | null
}

export interface ResolveTenureInput {
  nodes: ReadonlyArray<MasternodeDto>
  stats: MasternodeStatsDto | null
  coreTransactions: ReadonlyArray<Pick<Transaction, 'txid' | 'date' | 'blockHeight'>>
  tipHeight: number | null | undefined
  nowMs: number
  walletAddresses?: ReadonlySet<string>
  historiesByProTxHash?: ReadonlyMap<string, MasternodeHistoryDto>
  fallbackRegistrationMs?: number | null
  fallbackLoading?: boolean
}

export interface PortfolioTenureLookupResult {
  registrationMs: number | null
  history: MasternodeHistoryDto | null
}

export interface PortfolioInsightsCardProps {
  stats: MasternodeStatsDto | null
  topNode: TopPortfolioNode | null
  tenure: PortfolioHoldingTenure
  onOpenNode: (proTxHash: string) => void
}

export interface UseMasternodePortfolioOptions {
  resolveTenure?: boolean
  network?: Network | null
  tipHeight?: number | null
}

export interface UseMasternodePortfolioResult {
  nodes: MasternodeDto[]
  discovered: boolean
  nodesLoading: boolean
  stats: MasternodeStatsDto | null
  statsLoading: boolean
  coreTransactions: Transaction[]
  transactionsLoading: boolean
  summary: MasternodeWalletSummary
  projection: MasternodePortfolioProjection
  nextPayout: MasternodeNextPayout
  yieldMix: PortfolioYieldMix
  topNode: TopPortfolioNode | null
  tenure: PortfolioHoldingTenure
  now: number
}

export interface MasternodesViewFlagsInput {
  detailParam: string | null
  tabParam: string | null
  registerParam: string | null
  participateParam: string | null
  persistedWizardActive: boolean
}

export interface MasternodesViewFlags {
  tab: MasternodesTab
  registering: boolean
  participating: boolean
}

export interface MasternodesNodeRowProps extends NodeTableRowProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesNodeCardProps extends NodeCardProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesNodesTabProps extends NodesTabProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesSharedTabProps extends SharedTabProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}
