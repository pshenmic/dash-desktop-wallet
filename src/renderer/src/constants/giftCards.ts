import type { GiftCardOrderStatus, GiftCardProviderId } from '@renderer/api/types'

export const EXPLORE_ROUTE = '/explore'
export const GIFT_CARDS_FAVORITES_PREFIX = 'dash-wallet:gift-card-favorites:'

export const GIFT_CARD_PROVIDER_META: Record<
  GiftCardProviderId,
  { name: string; badge: string; badgeClass: string }
> = {
  ctx: {
    name: 'CTX Spend',
    badge: 'CTX',
    badgeClass: 'bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint',
  },
  piggy: {
    name: 'PiggyCards',
    badge: 'Piggy',
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  cardsrelay: {
    name: 'CardsRelay',
    badge: 'Relay',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
  },
  bitrefill: {
    name: 'Bitrefill',
    badge: 'Bitrefill',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  },
}

export const GIFT_CARD_STATUS_META: Record<
  GiftCardOrderStatus,
  { label: string; toneClass: string }
> = {
  awaiting_payment: {
    label: 'Awaiting Payment',
    toneClass: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  processing: {
    label: 'Processing',
    toneClass: 'bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint',
  },
  complete: {
    label: 'Complete',
    toneClass: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Cancelled',
    toneClass: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  },
  refunded: {
    label: 'Refunded',
    toneClass: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  },
  expired: {
    label: 'Expired',
    toneClass: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue/56 dark:bg-white/10 dark:text-white/56',
  },
  unknown: {
    label: 'Pending',
    toneClass: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue/56 dark:bg-white/10 dark:text-white/56',
  },
}

export const GIFT_CARD_CATEGORIES = ['All', 'Favorites', 'Retail', 'Food', 'Travel', 'Gaming'] as const
export type GiftCardCategory = (typeof GIFT_CARD_CATEGORIES)[number]

export const GIFT_CARD_COPY = {
  emptyTitle: 'Gift Cards Disabled',
  emptySubtitle: 'Enable a provider below to browse merchants.',
  noCatalog: 'No matching gift cards',
  noOrders: 'No orders yet',
  providersTitle: 'Providers',
  catalogTab: 'Catalog',
  ordersTab: 'My Orders',
  searchPlaceholder: 'Search merchants',
  mainnetOnly: 'Mainnet only',
  guestAllowed: 'Guest checkout',
  signedIn: 'Signed in',
  codeSent: 'Code sent',
  signedOut: 'Signed out',
  off: 'Off',
  enable: 'Enable',
  disable: 'Disable',
  signIn: 'Sign in',
  signOut: 'Sign out',
  buy: 'Buy',
  redeem: 'Redeem',
  refresh: 'Refresh',
  getQuote: 'Get quote',
  payNow: 'Pay now',
  openLink: 'Open redeem link',
  codeLabel: 'Card code',
  pinLabel: 'PIN',
  orderIdLabel: 'Order ID',
  txidLabel: 'Transaction ID',
  invoiceLabel: 'Invoice address',
  discountLabel: 'Discount',
  totalLabel: 'Total',
  providerLabel: 'Provider',
  expiresLabel: 'Expires in',
} as const
