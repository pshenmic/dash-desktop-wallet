import { randomUUID } from 'node:crypto'
import {
  CARDSRELAY_CLIENT_ID,
  CARDSRELAY_PRODUCTION_URL,
  CARDSRELAY_STAGING_URL,
  GIFT_CARD_DEFAULT_CURRENCY,
} from '../../../constants/giftCards'
import type { GiftCardRedemption, GiftCardTokenBlob } from '../../../types/GiftCards'
import type { Network } from '../../../types/Network'
import {
  buildGiftCardBarcode,
  f64ToExactCents,
  isAllowedLogoUrl,
  type RawMerchantOffer,
} from '../../../utils/giftCards'
import { buildProviderUrl, giftCardFetch, GiftCardHttpError } from './http'

interface CrCatalogEntry {
  id: string
  name?: string | null
  logoUrl?: string | null
  currency?: string | null
  enabled?: boolean | null
  savingsPercentage?: number | null
  delivery?: { type?: string | null } | null
  denominationsType?: string | null
  denominations?: string[] | null
}

interface CrMerchantDetails {
  id: string
  enabled?: boolean
  denominationsType?: string
  denominations?: string[]
  savingsPercentage?: number | null
}

export interface CrOrderJson {
  id: string
  status: string
  reason?: string | null
  paymentFiatAmount?: string | null
  paymentFiatCurrency?: string | null
  savings?: number | null
  paymentUrls?: Record<string, string> | null
  expiresAt?: string | null
  cards?: Array<{
    number?: string | null
    pin?: string | null
    redeemUrl?: string | null
    redeemUrlChallenge?: string | null
    barcodeValue?: string | null
    barcodeFormat?: string | null
  }> | null
}

function parseCrError(status: number, bodyText: string): GiftCardHttpError {
  try {
    const parsed = JSON.parse(bodyText) as {
      code?: string
      attemptsLeft?: number
      retryAfter?: number
    }
    switch (parsed.code) {
      case 'CODE_INVALID':
        return new GiftCardHttpError(
          parsed.attemptsLeft !== undefined
            ? `That code is not right. ${parsed.attemptsLeft} ${parsed.attemptsLeft === 1 ? 'try' : 'tries'} left.`
            : 'That code is not right.',
          status,
          bodyText,
        )
      case 'CODE_EXPIRED':
        return new GiftCardHttpError('That code expired. Ask for a new code.', status, bodyText)
      case 'TOO_MANY_ATTEMPTS':
        return new GiftCardHttpError('Too many wrong codes. Ask for a new code.', status, bodyText)
      case 'OUT_OF_STOCK':
        return new GiftCardHttpError('This card is sold out. Choose another amount.', status, bodyText)
      case 'DAILY_LIMIT_REACHED':
        return new GiftCardHttpError('The daily CardsRelay spending limit is reached.', status, bodyText)
      case 'DENOMINATION_NOT_OFFERED':
        return new GiftCardHttpError('This merchant does not sell that amount.', status, bodyText)
      case 'CRYPTO_UNAVAILABLE':
        return new GiftCardHttpError('CardsRelay cannot accept Dash payments right now.', status, bodyText)
      default:
        break
    }
  } catch {
    // Ignore parse error and fall back below.
  }
  if (status === 401) {
    return new GiftCardHttpError('CardsRelay refused access. Sign in again.', status, bodyText)
  }
  if (status === 429) {
    return new GiftCardHttpError('CardsRelay is busy. Try again in a moment.', status, bodyText)
  }
  return new GiftCardHttpError('CardsRelay declined the request. Check the details and try again.', status, bodyText)
}

function parseCrCents(raw: string): number | null {
  const num = Number(raw.trim())
  return Number.isFinite(num) ? f64ToExactCents(num) : null
}

export class CardsRelayClient {
  private readonly baseUrl: string

  constructor(network: Network) {
    this.baseUrl = network === 'mainnet' ? CARDSRELAY_PRODUCTION_URL : CARDSRELAY_STAGING_URL
  }

  private async request<T>(
    method: 'GET' | 'POST',
    segments: string[],
    opts: {
      token?: string
      idempotencyKey?: string
      body?: unknown
    } = {},
  ): Promise<T> {
    const url = buildProviderUrl(this.baseUrl, segments)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Client-Id': CARDSRELAY_CLIENT_ID,
    }
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`
    }
    if (opts.idempotencyKey) {
      headers['Idempotency-Key'] = opts.idempotencyKey
    }
    let body: string | undefined
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }
    const res = await giftCardFetch(url, { method, headers, body })
    if (!res.ok) {
      throw parseCrError(res.status, res.text)
    }
    try {
      return JSON.parse(res.text) as T
    } catch {
      throw new Error('CardsRelay returned an unexpected response.')
    }
  }

  async requestAuthCode(email: string): Promise<void> {
    await this.request('POST', ['login'], { body: { email } })
  }

  async verifyEmail(email: string, code: string): Promise<GiftCardTokenBlob> {
    const data = await this.request<{ accessToken?: string; refreshToken?: string }>(
      'POST',
      ['verify-email'],
      { body: { email, code } },
    )
    if (!data.accessToken || !data.refreshToken) {
      throw new Error('CardsRelay returned an invalid sign-in response.')
    }
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    }
  }

  async refreshToken(refreshToken: string): Promise<GiftCardTokenBlob> {
    const data = await this.request<{ accessToken?: string; refreshToken?: string }>(
      'POST',
      ['refresh-token'],
      { body: { refreshToken } },
    )
    if (!data.accessToken || !data.refreshToken) {
      throw new Error('CardsRelay refused access. Sign in again.')
    }
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    }
  }

  async fetchCatalog(signedIn: boolean): Promise<RawMerchantOffer[]> {
    const entries = await this.request<CrCatalogEntry[]>('GET', ['catalog'])
    if (!Array.isArray(entries)) return []

    const offers: RawMerchantOffer[] = []
    for (const entry of entries) {
      if (!entry.enabled || !entry.name || !entry.name.trim()) continue
      const currency = (entry.currency ?? GIFT_CARD_DEFAULT_CURRENCY).trim().toUpperCase()
      if (currency !== GIFT_CARD_DEFAULT_CURRENCY) continue

      let fixedValuesCents: number[] = []
      let minCents: number | null = null
      let maxCents: number | null = null
      let wholeDollarsOnly = false

      if (Array.isArray(entry.denominations) && entry.denominations.length > 0) {
        const parsed = entry.denominations.map(parseCrCents).filter((v): v is number => v !== null)
        const dtype = (entry.denominationsType ?? '').toLowerCase()
        if (dtype === 'min-max' || dtype === 'min-max-major') {
          wholeDollarsOnly = dtype === 'min-max-major'
          if (parsed[0] !== undefined && parsed[1] !== undefined && parsed[0] <= parsed[1]) {
            minCents = parsed[0]
            maxCents = parsed[1]
          }
        } else {
          fixedValuesCents = Array.from(new Set(parsed)).sort((a, b) => a - b)
        }
      }

      offers.push({
        provider: 'cardsrelay',
        merchantId: entry.id,
        name: entry.name,
        currency,
        fixedValuesCents,
        minCents,
        maxCents,
        wholeDollarsOnly,
        discountBps:
          typeof entry.savingsPercentage === 'number' && Number.isFinite(entry.savingsPercentage)
            ? Math.max(0, Math.min(9_999, Math.round(entry.savingsPercentage)))
            : 0,
        instantDelivery: entry.delivery?.type?.toLowerCase() !== 'delayed',
        signedIn,
        logoUrl: isAllowedLogoUrl('cardsrelay', entry.logoUrl),
      })
    }
    return offers
  }

  async getMerchant(id: string): Promise<CrMerchantDetails> {
    const details = await this.request<CrMerchantDetails>('GET', ['merchants', id])
    if (details.id !== id) {
      throw new Error('CardsRelay returned unexpected merchant details.')
    }
    return details
  }

  async createOrder(
    accessToken: string,
    merchantId: string,
    faceCents: number,
    refundAddress: string,
  ): Promise<CrOrderJson> {
    const order = await this.request<CrOrderJson>('POST', ['gift-cards'], {
      token: accessToken,
      idempotencyKey: randomUUID(),
      body: {
        merchantId,
        fiatCurrency: GIFT_CARD_DEFAULT_CURRENCY,
        cryptoCurrency: 'DASH',
        fiatAmount: (faceCents / 100).toFixed(2),
        refundAddress,
      },
    })
    CardsRelayClient.verifyOrderAmount(order, faceCents)
    return order
  }

  async getOrder(accessToken: string, orderId: string, expectedCents?: number): Promise<CrOrderJson> {
    const order = await this.request<CrOrderJson>('GET', ['gift-cards', orderId], {
      token: accessToken,
    })
    if (order.id !== orderId) {
      throw new Error('CardsRelay returned a different order.')
    }
    if (expectedCents !== undefined) {
      CardsRelayClient.verifyOrderAmount(order, expectedCents)
    }
    return order
  }

  static verifyOrderAmount(order: CrOrderJson, limitCents: number): void {
    const raw = order.paymentFiatAmount?.trim()
    if (!raw) return
    const paid = Number(raw)
    if (!Number.isFinite(paid) || paid >= limitCents / 100 + 0.005) {
      throw new Error('CardsRelay changed this order price.')
    }
  }

  static dashPaymentUri(order: CrOrderJson): string | null {
    return order.paymentUrls?.['DASH.DASH'] ?? null
  }

  static extractRedemption(order: CrOrderJson): GiftCardRedemption | null {
    const card = order.cards?.[0]
    if (!card) return null
    const code = card.number?.trim() || null
    const pin = card.pin?.trim() || null
    const claimLink = card.redeemUrl?.trim() || null
    const barcode = buildGiftCardBarcode(card.barcodeFormat, card.barcodeValue)
    const extras: Array<{ label: string; value: string }> = []
    if (card.redeemUrlChallenge?.trim()) {
      extras.push({ label: 'Redeem challenge', value: card.redeemUrlChallenge.trim() })
    }
    if (!code && !pin && !claimLink && !barcode && extras.length === 0) {
      return null
    }
    return {
      code,
      pin,
      claimLink: claimLink && claimLink.startsWith('https://') ? claimLink : null,
      instructions: null,
      barcode,
      extras,
    }
  }
}
