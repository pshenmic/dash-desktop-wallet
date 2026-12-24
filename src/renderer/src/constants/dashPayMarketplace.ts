import type { MarketplaceHistoryKind, MarketplaceView } from '@renderer/api/types'
import type { SegmentOption } from '@renderer/types/SegmentedControl'

export const MARKETPLACE_PAGE_SIZE = 100

export const MARKETPLACE_SEARCH_DEBOUNCE_MS = 300

export const MARKETPLACE_FEE_RESERVE_CREDITS = 10_000_000n

export const MARKETPLACE_MAX_PRICE_CREDITS = 18_446_744_073_709_551_615n

export const MARKETPLACE_VIEW_OPTIONS: SegmentOption<MarketplaceView>[] = [
  { value: 'forSale', label: 'For Sale' },
  { value: 'all', label: 'All Names' },
]

export const MARKETPLACE_COPY = {
  searchPlaceholder: 'Search prefix…',
  sell: 'Sell',
  sellTitle: 'Sell Username',
  updatePrice: 'Update Price',
  listForSale: 'List for Sale',
  removeFromSale: 'Remove Listing',
  transfer: 'Transfer',
  buy: 'Buy',
  buyTitle: 'Buy Username',
  transferTitle: 'Transfer Username',
  yours: 'Yours',
  forSale: 'For Sale',
  notListed: 'Not Listed',
  loadMore: 'Load more',
  emptyForSale: 'No names for sale',
  emptyForSaleHint: 'Try All Names or search a prefix.',
  emptyAll: 'No usernames found',
  showAll: 'Show All Names',
  loadFailed: 'Could not load marketplace',
  detailLoadFailed: 'Could not load details',
  documentId: 'Document ID',
  ownerId: 'Owner Identity',
  price: 'Price',
  registered: 'Registered',
  history: 'Trade History',
  noHistory: 'No recorded events',
  feeReserve: 'Fee reserve',
  totalRequired: 'Max total',
  balance: 'Identity balance',
  balanceAfter: 'Balance after',
  insufficientCredits: 'Insufficient identity credits for this purchase.',
  noIdentityToBuy: 'Create an identity to buy usernames.',
  priceFieldLabel: 'Price (Dash)',
  pricePlaceholder: '0.00',
  review: 'Review',
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  confirmList: 'Confirm Listing',
  confirmUpdate: 'Update Price',
  confirmDelist: 'Remove Listing',
  confirmBuy: 'Buy Now',
  confirmTransfer: 'Confirm Transfer',
  listingPending: 'Updating listing…',
  buyingPending: 'Purchasing…',
  transferPending: 'Transferring…',
  selectUsername: 'Select username',
  noOwnedUsernames: 'No registered usernames yet.',
  myIdentities: 'My Identities',
  recipientId: 'Recipient Identity ID',
  recipientPlaceholder: 'Base58 identity ID',
  transferWarningTitle: 'Permanent transfer',
  transferWarningBody: 'This cannot be undone.',
  delistWarningTitle: 'Remove listing',
  delistWarningBody: 'This name will no longer be purchasable.',
  sameIdentityError: 'Choose a different identity.',
  invalidIdentityError: 'Enter a valid Base58 identity ID.',
  listDone: 'Listing updated',
  delistDone: 'Listing removed',
  buyDone: 'Username purchased',
  transferDone: 'Username transferred',
  hashLabel: 'Transition hash',
  actingAs: 'Acting as',
  recipient: 'Recipient',
  from: 'From',
  to: 'To',
  seller: 'Seller',
  buyer: 'Buyer',
  scannedPrefix: 'Scanned',
  namesSuffix: 'names',
} as const

export const MARKETPLACE_HISTORY_LABELS: Record<MarketplaceHistoryKind, string> = {
  registered: 'Registered',
  priceSet: 'Price set',
  purchased: 'Purchased',
  transferred: 'Transferred',
}

export const MARKETPLACE_GRID_CLASS = 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'

export const MARKETPLACE_ROW_BUTTON_CLASS =
  'flex w-full items-center gap-3 rounded-[.875rem] dash-block px-[.9375rem] py-[.75rem] text-left cursor-pointer transition-colors hover:dash-block-accent-5'

export const MARKETPLACE_TILE_CLASS =
  'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'
