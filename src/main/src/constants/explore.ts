import type { BuyProvider, ExploreNet } from '../types/Explore'
import type { Network } from '../types/Network'

export const EXPLORE_OBJECT_BASE =
  'https://firebasestorage.googleapis.com/v0/b/dash-wallet-firebase.appspot.com/o/'

export const EXPLORE_SOURCE_ENV = 'DW_EXPLORE_SOURCE'

export const EXPLORE_OBJECT_PATHS: Record<ExploreNet, string> = {
  mainnet: 'explore/explore-v4.db',
  testnet: 'explore/explore-v4-testnet.db',
}

export const EXPLORE_MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
export const EXPLORE_MAX_DB_BYTES = 256 * 1024 * 1024
export const EXPLORE_MAX_META_BYTES = 64 * 1024
export const EXPLORE_MAX_LOGO_BYTES = 2 * 1024 * 1024
export const EXPLORE_MAX_TILE_BYTES = 512 * 1024

export const EXPLORE_RECHECK_SECS = 6 * 3600
export const EXPLORE_METADATA_TIMEOUT_MS = 20_000
export const EXPLORE_DOWNLOAD_TIMEOUT_MS = 300_000
export const EXPLORE_ASSET_TIMEOUT_MS = 10_000

export const EXPLORE_MAX_PAGE = 50
export const EXPLORE_MAX_LOCATIONS = 30
export const EXPLORE_EARTH_KM = 6371.0

export const EXPLORE_DIR_NAME = 'explore'
export const EXPLORE_CACHE_DIR_NAME = 'explore-cache'
export const EXPLORE_CONSENT_FILE = 'consent.json'
export const EXPLORE_DB_ENTRY_NAME = 'explore.db'

export const EXPLORE_USER_AGENT = 'DashDesktopWallet/1.0'
export const EXPLORE_OSM_TILE_URL = 'https://tile.openstreetmap.org'

export const EXPLORE_LOGO_ALLOWED_HOSTS: ReadonlyArray<{
  scheme: 'https:'
  host: string
  pathPrefix: string
}> = [
  {
    scheme: 'https:',
    host: 'storage.googleapis.com',
    pathPrefix: '/dash-wallet-firebase.appspot.com/explore/',
  },
]

export const EXPLORE_REQUIRED_SCHEMA: ReadonlyArray<readonly [string, readonly string[]]> = [
  [
    'merchant',
    [
      'id',
      'active',
      'name',
      'merchantId',
      'paymentMethod',
      'type',
      'redeemType',
      'savingsPercentage',
      'address1',
      'address2',
      'address3',
      'address4',
      'city',
      'territory',
      'latitude',
      'longitude',
      'website',
      'phone',
      'logoLocation',
      'denominationsType',
      'source',
    ],
  ],
  [
    'atm',
    [
      'id',
      'active',
      'name',
      'manufacturer',
      'address1',
      'address2',
      'city',
      'territory',
      'postcode',
      'latitude',
      'longitude',
      'website',
      'phone',
      'type',
    ],
  ],
  [
    'gift_card_providers',
    ['merchantId', 'provider', 'savingsPercentage', 'active', 'denominationsType'],
  ],
  ['merchant_fts', ['name']],
  ['atm_fts', ['name', 'manufacturer']],
]

export const BUY_PROVIDER_URLS: Record<Exclude<BuyProvider, 'faucet'>, string> = {
  topper: 'https://www.topperpay.com/',
  uphold: 'https://uphold.com/',
  coinbase: 'https://www.coinbase.com/price/dash',
  kraken: 'https://www.kraken.com/prices/dash',
}

export const TESTNET_FAUCET_URL = 'https://faucet.testnet.networks.dash.org/'

export const EXPLORE_NETWORK_MAP: Record<Network, ExploreNet> = {
  mainnet: 'mainnet',
  testnet: 'testnet',
}
