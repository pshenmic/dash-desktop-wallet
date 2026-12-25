import { OVERVIEW_ROW_CLASS, OVERVIEW_SKELETON_CLASS } from './dashPayOverview'

export const MASTERNODE_STATS_PLACEHOLDER = '—'

export const SECONDS_PER_HOUR = 3_600
export const SECONDS_PER_DAY = 86_400

export const MASTERNODE_OVERVIEW_GRID_CLASS = OVERVIEW_ROW_CLASS

export const MASTERNODE_OVERVIEW_SKELETON_CLASS = OVERVIEW_SKELETON_CLASS

export const MASTERNODE_OVERVIEW_HERO_FRAME_CLASS = 'max-[1160px]:hidden absolute right-6 top-1/2 -translate-y-1/2 size-36 pointer-events-none'

export const MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS = 'relative flex min-w-0 flex-col gap-3 min-[1160px]:pr-40'

export const MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS = 'size-3.5! text-dash-primary-dark-blue/45 hover:text-dash-brand dark:text-white/45 dark:hover:text-dash-mint [&_svg]:size-3.5'

export const MASTERNODE_STATS_OVERVIEW_COPY = {
  regionLabel: 'Masternodes overview',
  loadingLabel: 'Loading masternode statistics',
  populatedEyebrow: 'Your masternodes',
  emptyEyebrow: 'Masternodes & EvoNodes',
  emptyTitle: 'Put your Dash to work.',
  emptyBody: 'Register a Regular masternode or EvoNode, join a shared masternode pool, or monitor nodes with watch-only keys.',
  totalStakeLabel: 'Total stake',
  walletRewardsLabel: 'Wallet rewards',
  registerAction: 'Register masternode',
  participateAction: 'Participate',
  importAction: 'Import keys',
  summaryHeading: 'Network & Nodes',
  regularRowLabel: 'Regular',
  sharedRowLabel: 'Shared',
  estApyLabel: 'Est. APY',
  payoutCadenceLabel: 'Payout cadence',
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
