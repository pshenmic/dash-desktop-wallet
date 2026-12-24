import { ExploreTab } from '@renderer/enums/Explore'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { DexOrderStatus, DexProvider } from '@renderer/api/types'

export const EXPLORE_ROUTE = '/explore'

export const EXPLORE_PARAMS = {
  tab: 'tab',
} as const

export const EXPLORE_TAB_LABELS: Record<ExploreTab, string> = {
  [ExploreTab.Swap]: 'Swap',
  [ExploreTab.Merchants]: 'Merchants',
  [ExploreTab.Atms]: 'ATMs',
  [ExploreTab.GiftCards]: 'Gift Cards',
  [ExploreTab.BuyDash]: 'Buy Dash',
}

export const EXPLORE_ACTIVE_TABS: readonly ExploreTab[] = [
  ExploreTab.Swap,
]

export const EXPLORE_HEADER_COPY = {
  subtitle: 'Cross-chain Dash swaps.',
} as const

export const DEX_ASSETS_CACHE_NAMESPACE = 'dex-assets'
export const DEX_ORDERS_CACHE_NAMESPACE = 'dex-orders'
export const DEX_ASSETS_LOAD_ERROR = 'Failed to load swap assets.'
export const DEX_ORDERS_LOAD_ERROR = 'Failed to load swap orders.'
export const DEX_ORDERS_REFRESH_MS = 30_000
export const DEX_QUOTE_DEBOUNCE_MS = 450

export const DEX_PROVIDER_LABELS: Record<DexProvider, string> = {
  near: 'NEAR Intents',
  maya: 'Maya Protocol',
}

export const DEX_PROVIDER_SHORT: Record<DexProvider, string> = {
  near: 'NEAR',
  maya: 'Maya',
}

export const DEX_ORDER_STATUS_META: Record<DexOrderStatus, { label: string; tone: StatusPillTone }> = {
  awaitingDeposit: { label: 'Awaiting deposit', tone: StatusPillTone.Warning },
  incomplete: { label: 'Incomplete', tone: StatusPillTone.Warning },
  pending: { label: 'Confirming', tone: StatusPillTone.Accent },
  swapping: { label: 'Swapping', tone: StatusPillTone.Accent },
  completed: { label: 'Completed', tone: StatusPillTone.Success },
  refunded: { label: 'Refunded', tone: StatusPillTone.Inactive },
  failed: { label: 'Failed', tone: StatusPillTone.Danger },
  expired: { label: 'Expired', tone: StatusPillTone.Inactive },
}

export const DEX_CHAIN_COLORS: Record<string, string> = {
  BTC: 'bg-[#F7931A]/15 text-[#F7931A]',
  ETH: 'bg-[#627EEA]/15 text-[#627EEA]',
  ARB: 'bg-[#28A0F0]/15 text-[#28A0F0]',
  BASE: 'bg-[#0052FF]/15 text-[#0052FF]',
  OP: 'bg-[#FF0420]/15 text-[#FF0420]',
  POL: 'bg-[#8247E5]/15 text-[#8247E5]',
  AVAX: 'bg-[#E84142]/15 text-[#E84142]',
  BSC: 'bg-[#F0B90B]/15 text-[#D4A100] dark:text-[#F0B90B]',
  SOL: 'bg-[#14F195]/15 text-[#0BA868] dark:text-[#14F195]',
  NEAR: 'bg-[#00EC97]/15 text-[#00A86B] dark:text-[#00EC97]',
  LTC: 'bg-[#345D9D]/15 text-[#345D9D] dark:text-[#7DA1D9]',
  DOGE: 'bg-[#C2A633]/15 text-[#A08620] dark:text-[#D9BD48]',
  BCH: 'bg-[#0AC18E]/15 text-[#0AC18E]',
  ZEC: 'bg-[#ECB244]/15 text-[#C78F22] dark:text-[#ECB244]',
  XRP: 'bg-[#23292F]/12 text-[#23292F] dark:bg-white/12 dark:text-white/85',
  ADA: 'bg-[#0033AD]/15 text-[#0033AD] dark:text-[#5B8DEF]',
  TRON: 'bg-[#EF0027]/15 text-[#EF0027]',
  TON: 'bg-[#0098EA]/15 text-[#0098EA]',
  SUI: 'bg-[#4DA2FF]/15 text-[#4DA2FF]',
  THOR: 'bg-[#33FF99]/15 text-[#14A35D] dark:text-[#33FF99]',
  MAYA: 'bg-[#00D2B4]/15 text-[#009F89] dark:text-[#00D2B4]',
  DASH: 'bg-dash-brand/15 text-dash-brand dark:bg-dash-mint/15 dark:text-dash-mint',
}

export const SWAP_COPY = {
  buyTab: 'Buy DASH',
  sellTab: 'Sell DASH',
  youPay: 'You pay',
  youReceive: 'You receive',
  assetLabel: 'Asset',
  selectAsset: 'Select asset',
  amountPlaceholder: '0.00',
  maxButton: 'Max',
  destinationLabel: 'Destination address',
  refundLabel: 'Refund address',
  destinationPlaceholder: 'Paste recipient address',
  refundPlaceholder: 'Paste refund address',
  quoteTitle: 'Swap quote',
  providersTitle: 'Routes',
  bestBadge: 'Best',
  rateLabel: 'Rate',
  minReceiveLabel: 'Minimum',
  estTimeLabel: 'Est. time',
  feeLabel: 'Fee',
  expiresLabel: 'Expires',
  memoRequired: 'Memo required',
  expiredBanner: 'Quote expired',
  refreshButton: 'Refresh',
  getQuoteButton: 'Get quote',
  quotingLabel: 'Quoting…',
  buyCta: 'Buy DASH',
  reviewSellCta: 'Review swap',
  creatingOrder: 'Creating order…',
  testnetNoticeTitle: 'Mainnet only',
  testnetNoticeDesc: 'Live swaps run on mainnet. Preview quotes remain available.',
  ordersTitle: 'Recent swaps',
  ordersEmpty: 'No swaps yet',
  ordersEmptyDesc: 'Completed and pending swaps appear here.',
  refreshAll: 'Refresh',
  searchAssetsPlaceholder: 'Search symbol or chain…',
  noAssetsFound: 'No matching assets',
  allChains: 'All',
  confirmTitle: 'Confirm swap',
  confirmAction: 'Send swap',
  confirming: 'Broadcasting…',
  cancel: 'Cancel',
  passwordLabel: 'Wallet password',
  passwordPlaceholder: 'Enter wallet password',
  passwordRequired: 'Enter your wallet password.',
  warningNonRefundable: 'Double-check the destination address. Cross-chain swaps cannot be reversed.',
  depositTitle: 'Send deposit',
  depositAddressLabel: 'Deposit address',
  depositMemoLabel: 'Memo',
  depositAmountLabel: 'Exact amount',
  depositTimeLeft: 'Time left',
  copy: 'Copy',
  checkStatus: 'Refresh status',
  checkingStatus: 'Refreshing…',
  close: 'Close',
  orderDetailTitle: 'Swap details',
  statusLabel: 'Status',
  providerLabel: 'Provider',
  sentLabel: 'Sent',
  expectedLabel: 'Expected',
  receivedLabel: 'Received',
  recipientLabel: 'Recipient',
  dashTxidLabel: 'Dash txid',
  outboundTxLabel: 'Payout tx',
  refundReasonLabel: 'Refund reason',
  openExplorer: 'Explorer',
  memoNotice: 'Include the memo with your deposit.',
} as const

export const SWAP_INPUT_CLASS =
  'h-12 w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 text-sm font-medium outline-none transition-colors dash-text-default placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint'

export const SWAP_MONO_INPUT_CLASS =
  'h-12 w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 font-mono text-xs outline-none transition-colors dash-text-default placeholder:font-dash-main placeholder:text-sm placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint'
