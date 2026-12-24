export type ExploreNet = 'mainnet' | 'testnet'

export type ExploreSyncError =
  | 'offline'
  | 'refused'
  | 'badMetadata'
  | 'tooLarge'
  | 'truncated'
  | 'corrupt'
  | 'checksum'
  | 'schema'
  | 'storage'

export interface ExploreRemoteMeta {
  timestamp: number
  checksum: string
  size: number
  md5: Uint8Array | null
}

export interface ExploreInstalled {
  timestamp: number
  syncedAt: number
  merchants: number
  atms: number
  bytes: number
}

export interface ExploreStatus {
  consented: boolean
  installed: ExploreInstalled | null
  directory: ExploreNet
  sourceHost: string
  checkedAt: number | null
  lastError: ExploreSyncError | null
}

export interface ExploreCoord {
  lat: number
  lon: number
}

export interface ExploreBounds {
  south: number
  north: number
  west: number
  east: number
}

export type MerchantScope = 'online' | 'nearby' | 'all'
export type PaymentFilter = 'any' | 'dash' | 'giftCard'
export type ExploreSort = 'distance' | 'name' | 'discount'
export type MerchantKind = 'online' | 'physical' | 'both'
export type PaymentMethod = 'dash' | 'giftCard'

export interface MerchantQuery {
  text: string
  scope: MerchantScope
  payment: PaymentFilter
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  territory: string | null
  sort: ExploreSort
  offset: number
  limit: number
}

export interface ExploreLocation {
  id: number
  address: string[]
  city: string | null
  territory: string | null
  coord: ExploreCoord
  distanceKm: number | null
  phone: string | null
}

export interface MerchantSummary {
  merchantId: string
  rowId: number
  name: string
  kind: MerchantKind
  payment: PaymentMethod
  discountBps: number
  locations: number
  nearest: ExploreLocation | null
  hasLogo: boolean
}

export interface MerchantPage {
  items: MerchantSummary[]
  total: number
  offset: number
}

export interface ProviderOffer {
  provider: string
  discountBps: number
  denominations: string
}

export interface MerchantDetail {
  summary: MerchantSummary
  website: string | null
  phone: string | null
  providers: ProviderOffer[]
  locations: ExploreLocation[]
}

export type AtmFilter = 'any' | 'buy' | 'sell'
export type AtmKind = 'buy' | 'sell' | 'buyAndSell'

export interface AtmQuery {
  text: string
  filter: AtmFilter
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  sort: ExploreSort
  offset: number
  limit: number
}

export interface AtmSummary {
  id: number
  name: string
  manufacturer: string | null
  kind: AtmKind
  address: string[]
  city: string | null
  territory: string | null
  postcode: string | null
  coord: ExploreCoord
  distanceKm: number | null
  phone: string | null
  hasWebsite: boolean
}

export interface AtmPage {
  items: AtmSummary[]
  total: number
  offset: number
}

export interface ExplorePlace {
  label: string
  coord: ExploreCoord
}

export type ExploreRowKind = 'merchant' | 'atm'
export type ExploreAction = 'website' | 'call' | 'directions'
export type BuyProvider = 'topper' | 'uphold' | 'coinbase' | 'kraken' | 'faucet'

export interface ExploreContact {
  name: string
  website: string | null
  phone: string | null
  coord: ExploreCoord | null
  address: string[]
}

export interface MapTileResult {
  dataUrl: string
  cached: boolean
}
