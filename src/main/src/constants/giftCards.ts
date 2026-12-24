import type { GiftCardProviderId } from '../types/GiftCards'

export const GIFT_CARD_PROVIDERS: readonly GiftCardProviderId[] = [
  'ctx',
  'piggy',
  'cardsrelay',
  'bitrefill',
] as const

export const GIFT_CARD_PROVIDER_NAMES: Record<GiftCardProviderId, string> = {
  ctx: 'CTX Spend',
  piggy: 'PiggyCards',
  cardsrelay: 'CardsRelay',
  bitrefill: 'Bitrefill',
}

export const GIFT_CARD_MAX_CENTS = 250_000
export const GIFT_CARD_MIN_CENTS = 100
export const GIFT_CARD_DEFAULT_CURRENCY = 'USD'
export const GIFT_CARD_QUOTE_WINDOW_SECS = 120
export const GIFT_CARD_HTTP_TIMEOUT_MS = 20_000
export const GIFT_CARD_MAX_RESPONSE_BYTES = 8 * 1024 * 1024
export const GIFT_CARD_MAX_ERROR_BYTES = 64 * 1024
export const GIFT_CARD_MAX_BARCODE_LEN = 512

export const PIGGY_SERVICE_FEE_BPS = 150
export const PIGGY_EXCLUDED_PRODUCTS: ReadonlyArray<readonly [string, string]> = [
  ['174', 'Xbox Live'],
  ['174', 'Xbox Game Pass'],
]

export const CTX_PRODUCTION_URL = 'https://spend.ctx.com/'
export const CTX_STAGING_URL = 'https://staging.spend.ctx.com/'
export const CTX_CLIENT_ID = 'dcg_ios'

export const PIGGY_BASE_URL = 'https://api.piggy.cards/dash/v1/'
export const PIGGY_DEFAULT_COUNTRY = 'US'
export const PIGGY_DEFAULT_STATE = 'CA'

export const CARDSRELAY_PRODUCTION_URL = 'https://api.cardsrelay.com/'
export const CARDSRELAY_STAGING_URL = 'https://api-staging1.cardsrelay.com/'
export const CARDSRELAY_CLIENT_ID = 'dcg_desktop'

export const BITREFILL_BASE_URL = 'https://api.bitrefill.com/'
export const BITREFILL_MCP_RESOURCE = 'https://api.bitrefill.com/mcp'
export const BITREFILL_OAUTH_ISSUER = 'https://api.bitrefill.com/oauth/mcp'
export const BITREFILL_OAUTH_TIMEOUT_MS = 180_000

export const DEFAULT_GIFT_CARD_ENABLED: Record<GiftCardProviderId, boolean> = {
  ctx: false,
  piggy: false,
  cardsrelay: false,
  bitrefill: false,
}

export const GIFT_CARD_LOGO_ALLOWED_HOSTS: Record<GiftCardProviderId, ReadonlyArray<{ host: string; pathPrefix: string }>> = {
  ctx: [{ host: 'ctx-spend.s3.us-west-2.amazonaws.com', pathPrefix: '/' }],
  piggy: [{ host: 'piggy.cards', pathPrefix: '/image/' }],
  cardsrelay: [
    { host: 'ops.cardsrelay.com', pathPrefix: '/files/' },
    { host: 'assets.cardsrelay.com', pathPrefix: '/' },
  ],
  bitrefill: [{ host: 'cdn.bitrefill.com', pathPrefix: '/primg/' }],
}

export const GIFT_CARD_MANUAL_ALIASES: Record<string, string> = {
  'amazon com': 'amazon',
  'dominos pizza': 'dominos',
  'the home depot': 'home depot',
  tjx: 'tj maxx',
  't j maxx': 'tj maxx',
  'tj maxx': 'tj maxx',
}

export const GIFT_CARD_PROVIDER_RANK: Record<GiftCardProviderId, number> = {
  ctx: 0,
  piggy: 1,
  bitrefill: 2,
  cardsrelay: 3,
}
