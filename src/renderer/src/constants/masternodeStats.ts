import { MasternodesTab } from '@renderer/enums/Masternodes'
import type { MasternodeYieldBucketKey, PortfolioRewardsPeriod } from '@renderer/types/MasternodeStats'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { OVERVIEW_ROW_CLASS, OVERVIEW_SKELETON_CLASS } from './dashPayOverview'

export const MASTERNODE_STATS_PLACEHOLDER = '—'

export const SECONDS_PER_MINUTE = 60
export const SECONDS_PER_HOUR = 3_600
export const SECONDS_PER_DAY = 86_400
export const MONTHS_PER_YEAR = 12
export const DASH_DEFAULT_BLOCK_TIME_SECONDS = 157.5
export const MAX_PORTFOLIO_CHART_BARS = 72
export const MIN_VISIBLE_YIELD_BAR_PERCENT = 2

export const PORTFOLIO_TENURE_CACHE_NAMESPACE = 'masternode-portfolio-tenure'
export const PORTFOLIO_TRANSACTIONS_CACHE_NAMESPACE = 'transactions'

export const EMPTY_TENURE_LOOKUP = {
  registrationMs: null,
  history: null,
} as const

export const DEFAULT_PORTFOLIO_REWARDS_PERIOD: PortfolioRewardsPeriod = '30d'

export const PORTFOLIO_REWARDS_PERIOD_DAYS: Readonly<Partial<Record<PortfolioRewardsPeriod, number>>> = {
  '30d': 30,
  '90d': 90,
}

export const PORTFOLIO_REWARDS_PERIOD_OPTIONS: SegmentOption<PortfolioRewardsPeriod>[] = [
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: 'all', label: 'All' },
]

export const MASTERNODE_OVERVIEW_GRID_CLASS = OVERVIEW_ROW_CLASS

export const MASTERNODE_OVERVIEW_KPI_GRID_CLASS = 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'

export const MASTERNODE_OVERVIEW_ANALYTICS_SPLIT_CLASS = 'grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]'

export const MASTERNODE_OVERVIEW_SKELETON_CLASS = OVERVIEW_SKELETON_CLASS

export const MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS = 'h-28 rounded-[.9375rem] animate-pulse bg-dash-primary-dark-blue/8 dark:bg-white/8'

export const MASTERNODE_OVERVIEW_CHART_SKELETON_CLASS = 'h-56 rounded-[.9375rem] animate-pulse bg-dash-primary-dark-blue/8 dark:bg-white/8'

export const MASTERNODE_OVERVIEW_HERO_FRAME_CLASS = 'max-[1160px]:hidden absolute right-6 top-1/2 -translate-y-1/2 size-36 pointer-events-none'

export const MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS = 'relative flex min-w-0 flex-col gap-3 min-[1160px]:pr-40'

export const MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS = 'size-3.5! text-dash-primary-dark-blue/45 hover:text-dash-brand dark:text-white/45 dark:hover:text-dash-mint [&_svg]:size-3.5'

export const TRACKED_WATCH_ONLY_BADGE_CLASS = 'inline-flex shrink-0 items-center rounded-full border border-dash-orange/30 bg-dash-orange/12 px-2 py-0.5 text-[0.6875rem] font-semibold leading-tight text-amber-700 dark:border-dash-orange/35 dark:bg-dash-orange/15 dark:text-dash-orange'

export const YIELD_BUCKET_DEFINITIONS: ReadonlyArray<{
  key: MasternodeYieldBucketKey
  label: string
  targetTab: MasternodesTab
  nodeType: 'Regular' | 'Evo'
  isShared: boolean
  barClassName: string
  dotClassName: string
}> = [
  {
    key: 'solo-regular',
    label: 'Solo Regular',
    targetTab: MasternodesTab.Nodes,
    nodeType: 'Regular',
    isShared: false,
    barClassName: 'bg-dash-brand',
    dotClassName: 'bg-dash-brand',
  },
  {
    key: 'solo-evo',
    label: 'Solo Evo',
    targetTab: MasternodesTab.Nodes,
    nodeType: 'Evo',
    isShared: false,
    barClassName: 'bg-emerald-500 dark:bg-dash-mint',
    dotClassName: 'bg-emerald-500 dark:bg-dash-mint',
  },
  {
    key: 'shared-regular',
    label: 'Shared Regular',
    targetTab: MasternodesTab.Shared,
    nodeType: 'Regular',
    isShared: true,
    barClassName: 'bg-violet-500 dark:bg-violet-400',
    dotClassName: 'bg-violet-500 dark:bg-violet-400',
  },
  {
    key: 'shared-evo',
    label: 'Shared Evo',
    targetTab: MasternodesTab.Shared,
    nodeType: 'Evo',
    isShared: true,
    barClassName: 'bg-amber-500 dark:bg-amber-400',
    dotClassName: 'bg-amber-500 dark:bg-amber-400',
  },
]

export const MASTERNODE_STATS_OVERVIEW_COPY = {
  regionLabel: 'Masternodes overview',
  loadingLabel: 'Loading masternode statistics',
  populatedEyebrow: 'Your masternodes',
  emptyEyebrow: 'Masternodes & EvoNodes',
  emptyTitle: 'Put your Dash to work.',
  emptyBody: 'Register a Regular masternode or EvoNode, join a shared masternode pool, or monitor nodes with watch-only keys.',
  emptyTiersHeading: 'Network tiers & rewards',
  emptyRegularTierTitle: 'Regular Masternode',
  emptyRegularTierMeta: '1,000 Dash collateral · 1× governance vote',
  emptyEvoTierTitle: 'EvoNode',
  emptyEvoTierMeta: '4,000 Dash collateral · 4× governance vote',
  emptySharedTierTitle: 'Shared Pool',
  emptySharedTierMeta: 'Flexible Dash stake · fractional rewards at tier APY',
  emptySharedTierBadge: 'Shared',
  nextCyclePrefix: 'Next cycle',
  totalStakeLabel: 'Total stake',
  totalEarnedLabel: 'Total earned',
  walletRewardsLabel: 'Wallet rewards',
  projectedYieldLabel: 'Projected yield',
  projectedYieldTooltipAria: 'About projected yield estimate',
  projectedYieldTooltipDescription: 'Estimated from active stake and current network APY (before any external operator fee split).',
  projectedMonthlySuffix: '/ mo',
  projectedYearlySuffix: '/ yr',
  compactYearlySuffix: '/yr',
  apySuffix: 'APY',
  syncingNetworkApy: 'Syncing network APY…',
  nextPayoutLabel: 'Next payout',
  nextPayoutSyncing: 'Syncing queue…',
  nextPayoutDueSoon: 'Due soon',
  nextPayoutFirstCycle: 'First cycle',
  nextPayoutAfterConfirmation: 'After confirmation',
  nextPayoutPausedBan: 'Paused (PoSe ban)',
  nextPayoutPausedBanSubtext: 'Update service to resume',
  nextPayoutPausedDissolved: 'Paused',
  nextPayoutPausedDissolvedSubtext: 'Masternode dissolved',
  nextPayoutCycleSuffix: 'cycle',
  nextPayoutNoActiveStake: 'No active stake',
  nextPayoutQueueUnavailable: 'Queue interval unavailable',
  trackedWatchOnlyBadge: 'Tracked (watch-only)',
  trackedStakePillLabel: 'Tracked:',
  registerAction: 'Register masternode',
  participateAction: 'Participate',
  importAction: 'Import keys',
  summaryHeading: 'Network & Nodes',
  regularRowLabel: 'Regular',
  sharedRowLabel: 'Shared',
  estApyLabel: 'Est. APY',
  activeNetworkLabel: 'Active network',
  activeNetworkTooltipAria: 'About active network counts',
  activeNetworkTooltipDescription: 'Enabled nodes currently in the reward queue out of all registered nodes on the network.',
  activeNetworkTooltipEnabledLabel: 'Enabled (active)',
  activeNetworkTooltipBannedLabel: 'PoSe-banned',
  activeNetworkTooltipTotalLabel: 'Total registered',
  activeNetworkTooltipRegularLabel: 'Regular (1,000 Dash)',
  activeNetworkTooltipEvoLabel: 'EvoNodes (4,000 Dash)',
  regularApyShort: 'MN',
  evoApyShort: 'Evo',
  regularNodesLabel: 'Masternodes',
  evoNodesLabel: 'EvoNodes',
  activeSuffix: 'active',
  bannedSuffix: 'Banned',
  watchOnlySuffix: 'Watch-only',
  sharedSuffix: 'Shared',
  noNodesLinked: 'No masternodes linked',
  noPayoutsYet: 'No payouts yet',
  payoutOne: 'payout',
  payoutMany: 'payouts',
  blocksSuffix: 'blocks',
  daysSuffix: 'days',
  hoursSuffix: 'h',
  stakeHiddenLabel: 'Total stake hidden',
  rewardsHiddenLabel: 'Total earned hidden',
  projectedHiddenLabel: 'Projected yield hidden',
  fiatHiddenLabel: 'Fiat estimate hidden',
} as const

export const PORTFOLIO_REWARDS_CHART_COPY = {
  title: 'Masternode rewards',
  description: 'Coinbase block rewards received across your wallet',
  periodAriaLabel: 'Rewards chart period',
  chartAriaLabel: 'Wallet masternode rewards bar chart in Dash',
  emptyLifetime: 'No masternode rewards received yet — payouts appear here automatically after your first reward block.',
  emptyPeriod: 'No masternode rewards received in this period.',
  amountsHidden: 'Amounts hidden',
  averageLabel: 'Avg',
  rewardLabel: 'Rewards',
  fiatLabel: 'Value',
  keyboardHint: 'Hover or use Left and Right arrows to inspect reward periods.',
} as const

export const YIELD_MIX_CARD_COPY = {
  title: 'Yield mix',
  subtitle: 'Projected annual return by masternode tier',
  allocationBarAriaLabel: 'Projected yield allocation by masternode tier',
  emptyNoStake: 'No collateral stake held in this wallet (operator or voting keys only).',
  stakeSuffix: 'stake',
  activeSuffix: 'active',
  nodeSingular: 'node',
  nodePlural: 'nodes',
  yieldShareSuffix: 'of yield',
  stakeShareSuffix: 'of stake',
} as const

export const PORTFOLIO_INSIGHTS_COPY = {
  title: 'Portfolio insights',
  topEarnerLabel: 'Top earner',
  topContributorLabel: 'Top contributor',
  noTopNode: 'No eligible masternodes',
  holdingTenureLabel: 'Holding tenure',
  tenureConfirmingPrimary: 'Confirming registration',
  tenureConfirmingSecondary: 'Awaiting first block',
  tenureLoadingPrimary: 'Resolving tenure…',
  tenureLoadingSecondary: 'Checking registration block',
  tenureUnavailableSecondary: 'Registration date unavailable',
  tenureActivePrefix: 'Active',
  tenureSincePrefix: 'since',
  tenureUnderDay: 'Active <1d',
} as const

export const MASTERNODE_DASHBOARD_CARD_COPY = {
  title: 'Masternodes',
  viewAll: 'View all',
  yourStake: 'Your stake',
  totalEarned: 'Total earned',
  earnedRewards: 'Total earned',
  projectedMonthly: 'Projected / mo',
  nextPayout: 'Next payout',
  networkApy: 'Network Est. APY',
  registerButton: 'Register',
  importButton: 'Import',
  emptyDescription: 'Earn rewards by running or sharing a Dash Masternode or EvoNode.',
  loadingDescription: 'Loading masternodes…',
  stakeHiddenLabel: 'Masternode stake hidden',
  rewardsHiddenLabel: 'Masternode rewards hidden',
  projectedHiddenLabel: 'Projected masternode yield hidden',
} as const
