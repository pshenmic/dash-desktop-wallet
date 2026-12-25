export const MASTERNODE_STATS_PLACEHOLDER = '—'

export const SECONDS_PER_HOUR = 3_600
export const SECONDS_PER_DAY = 86_400

export const MASTERNODE_OVERVIEW_GRID_CLASS = 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 mb-4'

export const MASTERNODE_OVERVIEW_CARD_CLASS = 'relative flex min-w-0 flex-col justify-between gap-2 rounded-2xl p-4 dash-card-base shadow-[0_0_24px_0_rgba(12,28,51,0.06)]'

export const MASTERNODE_OVERVIEW_SKELETON_CLASS = 'h-[6.5rem] rounded-2xl animate-pulse bg-dash-primary-dark-blue/8 dark:bg-white/8'

export const MASTERNODE_STATS_OVERVIEW_COPY = {
  regionLabel: 'Masternodes overview',
  loadingLabel: 'Loading masternode statistics',
  stakeTitle: 'Your Stake & Nodes',
  rewardsTitle: 'Wallet Rewards',
  apyTitle: 'Est. APY & Cadence',
  networkTitle: 'Network Nodes',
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
} as const

export const MASTERNODE_DASHBOARD_CARD_COPY = {
  title: 'Masternodes',
  viewAll: 'View all',
  yourStake: 'Your stake',
  earnedRewards: 'Earned rewards',
  networkApy: 'Network Est. APY',
  registerButton: 'Register',
  importButton: 'Import',
  emptyDescription: 'Earn rewards by running or sharing a Dash Masternode or EvoNode.',
  loadingDescription: 'Loading masternodes…',
  stakeHiddenLabel: 'Masternode stake hidden',
  rewardsHiddenLabel: 'Masternode rewards hidden',
} as const
