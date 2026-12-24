import { ExploreTab } from '@renderer/enums/Explore'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type {
  AtmFilter,
  BuyProvider,
  DexOrderStatus,
  DexProvider,
  ExploreCoord,
  ExploreSort,
  ExploreSyncError,
  MerchantScope,
  PaymentFilter,
} from '@renderer/api/types'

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
  ExploreTab.Merchants,
  ExploreTab.Atms,
  ExploreTab.GiftCards,
  ExploreTab.BuyDash,
]

export const EXPLORE_HEADER_COPY = {
  subtitle: 'Swap, spend, find ATMs, or buy Dash.',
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

export const EXPLORE_PAGE_SIZE = 30

export const DEFAULT_MAP_CENTER: ExploreCoord = { lat: 40.7128, lon: -74.006 }
export const DEFAULT_MAP_ZOOM = 4
export const MIN_MAP_ZOOM = 2
export const MAX_MAP_ZOOM = 18
export const MAP_TILE_SIZE = 256
export const MAP_CLUSTER_RADIUS_PX = 42
export const MAX_TILE_CACHE_ENTRIES = 128

export const MERCHANT_SCOPE_OPTIONS: ReadonlyArray<{ value: MerchantScope; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'nearby', label: 'Nearby' },
]

export const MERCHANT_PAYMENT_OPTIONS: ReadonlyArray<{ value: PaymentFilter; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: 'dash', label: 'Dash' },
  { value: 'giftCard', label: 'Gift Card' },
]

export const MERCHANT_SORT_OPTIONS: ReadonlyArray<{ value: ExploreSort; label: string }> = [
  { value: 'name', label: 'Name' },
  { value: 'distance', label: 'Nearest' },
  { value: 'discount', label: 'Discount' },
]

export const ATM_FILTER_OPTIONS: ReadonlyArray<{ value: AtmFilter; label: string }> = [
  { value: 'any', label: 'All' },
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
]

export const MONOGRAM_TONE_CLASSES: readonly string[] = [
  'bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/14 dark:text-dash-mint',
  'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300',
  'bg-amber-500/12 text-amber-700 dark:bg-amber-400/16 dark:text-amber-300',
  'bg-violet-500/12 text-violet-700 dark:bg-violet-400/16 dark:text-violet-300',
  'bg-rose-500/12 text-rose-700 dark:bg-rose-400/16 dark:text-rose-300',
  'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-400/16 dark:text-cyan-300',
]

export interface BuyDashOption {
  id: Exclude<BuyProvider, 'faucet'>
  name: string
  hint: string
  accentClass: string
  badgeText: string
}

export const BUY_DASH_OPTIONS: readonly BuyDashOption[] = [
  {
    id: 'topper',
    name: 'Topper',
    hint: 'Card & Apple Pay',
    accentClass: 'bg-sky-500/14 text-sky-600 dark:bg-sky-400/16 dark:text-sky-300',
    badgeText: 'T',
  },
  {
    id: 'uphold',
    name: 'Uphold',
    hint: 'Bank & card',
    accentClass: 'bg-emerald-500/14 text-emerald-600 dark:bg-emerald-400/16 dark:text-emerald-300',
    badgeText: 'U',
  },
  {
    id: 'coinbase',
    name: 'Coinbase',
    hint: 'Major exchange',
    accentClass: 'bg-blue-600/14 text-blue-600 dark:bg-blue-400/16 dark:text-blue-300',
    badgeText: 'C',
  },
  {
    id: 'kraken',
    name: 'Kraken',
    hint: 'Exchange & bank',
    accentClass: 'bg-violet-500/14 text-violet-600 dark:bg-violet-400/16 dark:text-violet-300',
    badgeText: 'K',
  },
]

export const SYNC_ERROR_LABELS: Record<ExploreSyncError, string> = {
  offline: 'Offline — could not reach directory server.',
  refused: 'Directory server refused the request.',
  badMetadata: 'Published directory metadata is invalid.',
  tooLarge: 'Directory archive exceeded size limits.',
  truncated: 'Download ended early. Try again.',
  corrupt: 'Directory archive failed integrity check.',
  checksum: 'Directory checksum mismatch.',
  schema: 'Directory database schema is unsupported.',
  storage: 'Could not save directory on disk.',
}

export const EXPLORE_COPY = {
  consentTitle: 'Download directory',
  consentDescription: 'Fetches the verified Dash merchant and ATM database for offline search.',
  consentAction: 'Download',
  consentDismiss: 'Remove data',
  refresh: 'Refresh',
  syncing: 'Syncing…',
  searchMerchants: 'Search merchants…',
  searchAtms: 'Search ATMs…',
  searchLocation: 'Jump to city or ZIP…',
  noMerchants: 'No merchants match your filters.',
  noAtms: 'No ATMs in this view.',
  showMore: 'Show more',
  loading: 'Loading…',
  website: 'Website',
  call: 'Call',
  directions: 'Directions',
  payNow: 'Pay now',
  sellers: 'Gift card sellers',
  locations: 'Locations',
  offlineMapNote: 'Offline grid',
  swapTitle: 'Cross-chain swap',
  swapSubtitle: 'Trade assets for Dash',
  swapAction: 'Open Swap',
  faucetTitle: 'Testnet faucet',
  faucetAction: 'Get test Dash',
  providersTitle: 'Buy online',
  atmsShortcutTitle: 'Cash ATMs',
  atmsShortcutAction: 'Find ATMs',
  receiveAddressLabel: 'Receive address',
} as const
