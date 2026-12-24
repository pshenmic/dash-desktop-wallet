import type {
  AtmFilter,
  BuyProvider,
  ExploreCoord,
  ExploreSort,
  ExploreSyncError,
  MerchantScope,
  PaymentFilter,
} from '@renderer/api/types'
import { ExploreTab } from '@renderer/enums/Explore'

export const EXPLORE_ROUTE = '/explore'

export const EXPLORE_PARAMS = {
  tab: 'tab',
} as const

export const EXPLORE_TAB_LABELS: Record<ExploreTab, string> = {
  [ExploreTab.Merchants]: 'Merchants',
  [ExploreTab.Atms]: 'ATMs',
  [ExploreTab.BuyDash]: 'Buy Dash',
}

export const EXPLORE_HEADER_COPY = {
  subtitle: 'Spend, find ATMs, or buy Dash.',
} as const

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
