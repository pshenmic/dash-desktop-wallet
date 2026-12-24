export type GiftCardProviderId = 'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill'

export type GiftCardEmailProviderId = 'ctx' | 'piggy' | 'cardsrelay'

export type GiftCardAuthKind = 'signedOut' | 'codeSent' | 'signedIn'

export type GiftCardOrderStatus =
  | 'awaiting_payment'
  | 'processing'
  | 'complete'
  | 'cancelled'
  | 'refunded'
  | 'expired'
  | 'unknown'

export type GiftCardBarcodeFormat = 'code128' | 'code39' | 'ean13' | 'upca' | 'qr' | 'other'

export interface GiftCardBarcode {
  format: GiftCardBarcodeFormat
  content: string
}

export interface GiftCardRedemption {
  code: string | null
  pin: string | null
  claimLink: string | null
  instructions: string | null
  barcode: GiftCardBarcode | null
  extras: Array<{ label: string; value: string }>
}

export interface GiftCardProviderStatus {
  provider: GiftCardProviderId
  name: string
  enabled: boolean
  supportedOnNetwork: boolean
  authKind: GiftCardAuthKind
  email: string | null
  supportsGuestCheckout: boolean
  requiresOAuth: boolean
  mainnetOnly: boolean
}

export interface GiftCardAuthResult {
  provider: GiftCardProviderId
  authKind: GiftCardAuthKind
  email: string | null
}

export interface GiftCardProviderOffer {
  provider: GiftCardProviderId
  merchantId: string
  productId?: number
  productName?: string
  currency: string
  fixedValuesCents: number[]
  minCents: number | null
  maxCents: number | null
  wholeDollarsOnly: boolean
  discountBps: number | null
  instantDelivery: boolean
  signedIn: boolean
  logoUrl?: string | null
}

export interface GiftCardCatalogItem {
  key: string
  name: string
  currency: string
  bestDiscountBps: number | null
  minCents: number | null
  maxCents: number | null
  fixedValuesCents: number[]
  hasRange: boolean
  hasFixed: boolean
  wholeDollarsOnly: boolean
  logoUrl: string | null
  offers: GiftCardProviderOffer[]
}

export interface GiftCardCatalogResult {
  merchants: GiftCardCatalogItem[]
  errors: Array<{ provider: GiftCardProviderId; message: string }>
}

export interface GiftCardSelectedOffer {
  provider: GiftCardProviderId
  merchantId: string
  productId?: number
  discountBps: number | null
  paymentCents: number | null
  instantDelivery: boolean
  signedIn: boolean
}

export interface CreateGiftCardQuoteParams {
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  productId?: number
  discountBps?: number
  guestEmail?: string
}

export interface GiftCardQuote {
  orderId: string
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  paymentCents: number | null
  dashDuffs: bigint
  discountBps: number
  invoiceAddress: string
  expiresAt: number
}

export interface PurchaseGiftCardParams {
  provider: GiftCardProviderId
  orderId: string
  password: string
}

export interface GiftCardOrder {
  orderId: string
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  dashDuffs: bigint
  discountBps: number
  txid: string | null
  status: GiftCardOrderStatus
  invoiceAddress: string | null
  expiresAt: number | null
  redemption: GiftCardRedemption | null
  createdAt: number
  updatedAt: number
}

export interface GiftCardAccountRow {
  wallet_id: string
  provider: string
  email: string
  encrypted_tokens: string
  updated_at: number
}

export interface GiftCardOrderRow {
  wallet_id: string
  order_id: string
  provider: string
  merchant_id: string
  merchant_name: string
  face_cents: number
  currency: string
  dash_duffs: string
  discount_bps: number
  txid: string | null
  status: string
  encrypted_redemption: string | null
  created_at: number
  updated_at: number
}

export interface GiftCardTokenBlob {
  accessToken?: string
  refreshToken?: string
  userId?: string
  password?: string
  clientId?: string
  expiresAt?: number
}

export interface GiftCardSealedPayload {
  kind: 'redemption' | 'pending_invoice'
  redemption?: GiftCardRedemption
  invoiceAddress?: string
  expiresAt?: number
  invoiceAccessToken?: string
}
