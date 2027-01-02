import type { MasternodeKeyRole } from '@renderer/api/types'
import type { NodeHistoryFilter, NodeHistoryPeriod } from '@renderer/types/MasternodeDetail'
import type { SegmentOption } from '@renderer/types/SegmentedControl'

export const KEY_ROW_ROLES: Readonly<Partial<Record<string, MasternodeKeyRole>>> = {
  owner: 'owner',
  voting: 'voting',
  operator: 'operator',
}

export const DEFAULT_NODE_HISTORY_PERIOD: NodeHistoryPeriod = '30d'

export const NODE_HISTORY_PERIOD_DAYS: Readonly<Partial<Record<NodeHistoryPeriod, number>>> = {
  '30d': 30,
  '60d': 60,
}

export const NODE_HISTORY_PERIOD_OPTIONS: SegmentOption<NodeHistoryPeriod>[] = [
  { value: '30d', label: '30 days' },
  { value: '60d', label: '60 days' },
  { value: 'all', label: 'All' },
]

export const NODE_HISTORY_PAGE_SIZE = 20

export const NODE_HISTORY_FILTERS: readonly NodeHistoryFilter[] = ['all', 'payouts', 'lifecycle']

export const NODE_HISTORY_FILTER_LABELS: Record<NodeHistoryFilter, string> = {
  all: 'All',
  payouts: 'Payouts',
  lifecycle: 'Lifecycle',
}

export const PROVIDER_TX_TYPE_LABELS: Readonly<Record<string, string>> = {
  PROVIDER_REGISTRATION: 'ProRegTx',
  PROVIDER_UPDATE_REGISTRAR: 'ProUpRegTx',
  PROVIDER_UPDATE_SERVICE: 'ProUpServTx',
  PROVIDER_UPDATE_REVOKE: 'ProUpRevTx',
  PROVIDER_DISSOLVE: 'ProDisTx',
}

export const NODE_HISTORY_BADGE_CLASSES = {
  payout: 'bg-[#4fc24f]/12 text-[#2d8a2d] dark:bg-dash-mint/12 dark:text-dash-mint',
  PROVIDER_REGISTRATION: 'bg-dash-brand/10 text-dash-brand dark:bg-dash-brand/25 dark:text-sky-300',
  PROVIDER_UPDATE_REGISTRAR: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue dark:bg-white/12 dark:text-white',
  PROVIDER_UPDATE_SERVICE: 'bg-dash-orange/12 text-amber-700 dark:bg-dash-orange/15 dark:text-dash-orange',
  PROVIDER_UPDATE_REVOKE: 'bg-[#cd2e00]/12 text-[#cd2e00] dark:bg-[#ff6c47]/12 dark:text-[#ff6c47]',
  PROVIDER_DISSOLVE: 'bg-[#cd2e00]/12 text-[#cd2e00] dark:bg-[#ff6c47]/12 dark:text-[#ff6c47]',
  default: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue/70 dark:bg-white/10 dark:text-white/70',
} as const

export const MN_CHART_WIDTH = 1000
export const MN_CHART_HEIGHT = 200
export const MN_CHART_PLOT_HEIGHT = 'h-40'
export const MN_CHART_BAR_FILL_RATIO = 0.72
export const MN_CHART_MAX_BAR_WIDTH = 42
export const MN_CHART_BAR_RADIUS = 6
export const SECONDS_PER_DAY = 86_400
export const SECONDS_PER_HOUR = 3_600
export const SECONDS_PER_MINUTE = 60

export const NODE_DETAIL_INLINE_REMOVE_BUTTON_CLASS = 'flex size-5 shrink-0 items-center justify-center rounded-[.3125rem] bg-[#cd2e00]/10 text-[#cd2e00] transition-colors hover:bg-[#cd2e00]/18 cursor-pointer dark:bg-[#ff6c47]/12 dark:text-[#ff6c47] dark:hover:bg-[#ff6c47]/22'

export const NODE_DETAIL_REVOKE_BUTTON_CLASS = 'dash-btn-base select-none h-9 px-4 py-0 rounded-[.75rem] text-sm font-dash-main font-medium capitalize inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed active:-translate-y-[-1px] disabled:active:translate-y-0 bg-[#f59e0b]/14 text-[#b45309] hover:bg-[#f59e0b]/22 dark:bg-[#fbbf24]/15 dark:text-[#fcd34d] dark:hover:bg-[#fbbf24]/24 disabled:opacity-45 disabled:hover:bg-[#f59e0b]/14 dark:disabled:hover:bg-[#fbbf24]/15'

export const NODE_KPI_COPY = {
  totalEarned: 'Total earned',
  lastPayout: 'Last payout',
  poseScore: 'PoSe score',
  estimatedApy: 'Est. APY',
  noPayoutsYet: 'No payouts yet',
  payoutSingular: 'payout',
  payoutPlural: 'payouts',
  neverPaid: 'Never',
  unavailable: '—',
  cadencePrefix: 'Payout every',
  cadenceUnavailable: 'Payout interval unavailable',
  historyUnavailable: 'Syncing network list',
  amountHiddenLabel: 'Total earned hidden',
  fiatHiddenLabel: 'Fiat value hidden',
  zeroPenalty: 'Healthy',
  penaltyActive: 'Penalty active',
} as const

export const NODE_CHARTS_COPY = {
  sectionTitle: 'Rewards history',
  periodAriaLabel: 'Chart time period',
  payoutsTitle: 'Payouts',
  payoutsDescription: 'Individual rewards received per block',
  payoutsEmpty: 'No payouts recorded in this period',
  payoutsAriaLabel: 'Masternode payouts bar chart in Dash',
  cumulativeTitle: 'Total rewards',
  cumulativeDescription: 'Running total of Dash earned vs. collateral',
  cumulativeEmpty: 'No rewards in this period',
  cumulativeAriaLabel: 'Total masternode rewards line chart in Dash',
  historyUnavailable: 'History unavailable while network list syncs',
  amountsHidden: 'Amounts hidden',
  totalLabel: 'Total',
  averageLabel: 'Avg',
  blockPrefix: '#',
  vsCollateralPrefix: 'vs.',
  collateralSuffix: 'collateral',
  stakeSuffix: 'stake',
  yieldLabel: 'Return',
  cumulativeLabel: 'Total earned',
  payoutLabel: 'Payout',
  keyboardHint: 'Hover or use Left and Right arrows to inspect points.',
} as const

export const NODE_HISTORY_COPY = {
  title: 'Recent node transactions',
  filterAriaLabel: 'Filter node transactions',
  payoutBadge: 'Payout',
  txidLabel: 'TXID',
  copyTxid: 'Copy transaction ID',
  historyUnavailable: 'History unavailable while network list syncs',
  emptyAll: 'No node transactions recorded yet',
  emptyPayouts: 'No payouts recorded yet',
  emptyLifecycle: 'No lifecycle transactions recorded yet',
  amountHiddenLabel: 'Payout amount hidden',
} as const

export const NODE_INLINE_REMOVE_COPY = {
  tooltipTemplate: 'Remove imported {role} key',
} as const
