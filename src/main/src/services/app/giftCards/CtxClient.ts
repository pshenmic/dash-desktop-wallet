import {
  CTX_CLIENT_ID,
  CTX_PRODUCTION_URL,
  CTX_STAGING_URL,
  GIFT_CARD_DEFAULT_CURRENCY,
} from '../../../constants/giftCards'
import type { GiftCardRedemption, GiftCardTokenBlob } from '../../../types/GiftCards'
import type { Network } from '../../../types/Network'
import {
  buildGiftCardBarcode,
  dashDecimalToDuffs,
  f64ToExactCents,
  isAllowedLogoUrl,
  type RawMerchantOffer,
} from '../../../utils/giftCards'
import { buildProviderUrl, giftCardFetch, GiftCardHttpError, sanitizeProviderError } from './http'

const MAX_MERCHANT_PAGES = 5

interface CtxMerchantJson {
  id: string
  name?: string
  currency?: string
  denominations?: Array<number | string>
  denominationValues?: Array<number | string>
  denominationsType?: string
  denominationType?: string
  minCardvalue?: number
  maxCardvalue?: number
  savingsPercentage?: number
  userDiscount?: number
  percentDiscount?: number
  logoUrl?: string
  logoTileUrl?: string
  enabled?: boolean
}

interface CtxMerchantsPage {
  pagination?: { pages?: number }
  result?: CtxMerchantJson[]
}

export interface CtxOrderJson {
  id: string
  status: string
  paymentUrls?: Record<string, string>
  merchantName?: string
  cardNumber?: string
  number?: string
  cardPin?: string
  pin?: string
  redeemUrl?: string
  redeemUrlChallenge?: string | number
  barcodeType?: unknown
  barcodeContent?: unknown
  cardFiatAmount?: number | string
  paymentFiatAmount?: number | string
  cardFiatCurrency?: string
  paymentFiatCurrency?: string
  paymentCryptoAmount?: string | number
  paymentCryptoCurrency?: string
}

function toCents(val: number | string | undefined): number | null {
  if (typeof val === 'number') return f64ToExactCents(val)
  if (typeof val === 'string') {
    const num = Number(val.trim())
    return Number.isFinite(num) ? f64ToExactCents(num) : null
  }
  return null
}

function parseOptionalNumber(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null
  if (typeof val === 'string') {
    const stripped = val.replace(/\s+/g, '')
    if (!stripped) return null
    const num = Number(stripped)
    return Number.isFinite(num) ? num : Number.NaN
  }
  return null
}

function lenientString(val: unknown): string | null {
  if (typeof val === 'string') {
    const trimmed = val.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof val === 'number' && Number.isSafeInteger(val)) {
    return String(val)
  }
  return null
}

function extractCtxError(bodyText: string): string | null {
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: string
      message?: string
      errors?: Array<{ id?: string; message?: string }>
    }
    const code = parsed.error ? sanitizeProviderError(parsed.error) : null
    const msg = parsed.message ? sanitizeProviderError(parsed.message) : null
    if (code && msg && code.toLowerCase() !== msg.toLowerCase()) return `${code}: ${msg}`
    if (code || msg) return code ?? msg
    const first = parsed.errors?.[0]
    if (first) {
      const id = first.id ? sanitizeProviderError(first.id) : null
      const fmsg = first.message ? sanitizeProviderError(first.message) : null
      if (id && fmsg && id.toLowerCase() !== fmsg.toLowerCase()) return `${id}: ${fmsg}`
      return id ?? fmsg
    }
  } catch {
    return null
  }
  return null
}

export class CtxClient {
  private readonly baseUrl: string

  constructor(network: Network) {
    this.baseUrl = network === 'mainnet' ? CTX_PRODUCTION_URL : CTX_STAGING_URL
  }

  private async request<T>(
    method: 'GET' | 'POST',
    segments: string[],
    opts: {
      query?: Record<string, string | number | undefined>
      token?: string
      body?: unknown
    } = {},
  ): Promise<T> {
    const url = buildProviderUrl(this.baseUrl, segments, opts.query)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Client-Id': CTX_CLIENT_ID,
    }
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`
    }
    let body: string | undefined
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }

    const res = await giftCardFetch(url, { method, headers, body })
    if (res.status === 401 || res.status === 403) {
      throw new GiftCardHttpError('CTX refused access. Sign in again.', res.status, res.text)
    }
    if (!res.ok) {
      if (segments[0] === 'login' || segments[0] === 'verify-email' || segments[0] === 'refresh-token') {
        throw new GiftCardHttpError('CTX could not sign in. Check the details and try again.', res.status, res.text)
      }
      const detail = extractCtxError(res.text)
      const message = detail
        ? `CTX declined the request (${detail}).`
        : 'CTX declined the request. Check the details and try again.'
      throw new GiftCardHttpError(message, res.status, res.text)
    }
    try {
      return JSON.parse(res.text) as T
    } catch {
      throw new Error('CTX returned an unexpected response.')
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
      throw new Error('CTX returned an invalid sign-in response.')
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
      throw new Error('CTX refused access. Sign in again.')
    }
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    }
  }

  async fetchMerchants(signedIn: boolean): Promise<RawMerchantOffer[]> {
    const offers: RawMerchantOffer[] = []
    for (let page = 1; page <= MAX_MERCHANT_PAGES; page++) {
      const data = await this.request<CtxMerchantsPage>('GET', ['merchants'], {
        query: { country: 'US', status: 'enabled', perPage: 1000, page },
      })
      const rows = Array.isArray(data.result) ? data.result : []
      for (const m of rows) {
        if (m.enabled === false) continue
        if (!m.name || !m.name.trim()) continue
        const currency = (m.currency || GIFT_CARD_DEFAULT_CURRENCY).trim().toUpperCase()
        if (currency !== GIFT_CARD_DEFAULT_CURRENCY) continue

        const rawDenoms = (m.denominations?.length ? m.denominations : m.denominationValues) ?? []
        const parsed = rawDenoms.map(toCents).filter((v): v is number => v !== null)
        const dtype = (m.denominationsType ?? m.denominationType ?? '').trim().toLowerCase()

        let fixedValuesCents: number[] = []
        let minCents: number | null = null
        let maxCents: number | null = null
        let wholeDollarsOnly = false

        if (dtype === 'min-max' || dtype === 'min-max-major') {
          wholeDollarsOnly = dtype === 'min-max-major'
          const lo = parsed[0] ?? null
          const hi = parsed[1] ?? null
          if (lo !== null && hi !== null && lo <= hi) {
            minCents = lo
            maxCents = hi
          }
        } else {
          const lo = m.minCardvalue !== undefined ? f64ToExactCents(m.minCardvalue) : null
          const hi = m.maxCardvalue !== undefined ? f64ToExactCents(m.maxCardvalue) : null
          if (lo !== null && hi !== null && lo <= hi) {
            minCents = lo
            maxCents = hi
          } else {
            fixedValuesCents = Array.from(new Set(parsed)).sort((a, b) => a - b)
          }
        }

        const rawBps = m.savingsPercentage ?? m.userDiscount
        const discountBps =
          typeof rawBps === 'number' && Number.isFinite(rawBps)
            ? Math.max(0, Math.min(9_999, Math.round(rawBps)))
            : typeof m.percentDiscount === 'number' && Number.isFinite(m.percentDiscount) && m.percentDiscount > 0
              ? Math.max(0, Math.min(9_999, Math.round(m.percentDiscount * 100)))
              : 0

        const logoUrl = isAllowedLogoUrl('ctx', m.logoUrl) ?? isAllowedLogoUrl('ctx', m.logoTileUrl)

        offers.push({
          provider: 'ctx',
          merchantId: m.id,
          name: m.name,
          currency,
          fixedValuesCents,
          minCents,
          maxCents,
          wholeDollarsOnly,
          discountBps,
          instantDelivery: true,
          signedIn,
          logoUrl,
        })
      }
      const totalPages = data.pagination?.pages ?? 1
      if (page >= totalPages) break
    }
    return offers
  }

  async createOrder(
    accessToken: string,
    merchantId: string,
    faceCents: number,
    currency: string = GIFT_CARD_DEFAULT_CURRENCY,
  ): Promise<CtxOrderJson> {
    const order = await this.request<CtxOrderJson>('POST', ['gift-cards'], {
      token: accessToken,
      body: {
        cryptoCurrency: 'DASH',
        fiatCurrency: currency,
        fiatAmount: (faceCents / 100).toFixed(2),
        merchantId,
      },
    })
    CtxClient.verifyOrderAmount(order, faceCents)
    return order
  }

  async getOrder(accessToken: string, orderId: string, expectedCents?: number): Promise<CtxOrderJson> {
    const order = await this.request<CtxOrderJson>('GET', ['gift-cards', orderId], {
      token: accessToken,
    })
    if (order.id !== orderId) {
      throw new Error('CTX returned details for a different gift card order.')
    }
    if (expectedCents !== undefined) {
      CtxClient.verifyOrderAmount(order, expectedCents)
    }
    return order
  }

  static verifyOrderAmount(order: CtxOrderJson, faceCents: number): void {
    const asked = faceCents / 100
    const cardAmt = parseOptionalNumber(order.cardFiatAmount)
    const payAmt = parseOptionalNumber(order.paymentFiatAmount)
    if (cardAmt !== null && (!Number.isFinite(cardAmt) || Math.abs(cardAmt - asked) >= 0.005)) {
      throw new Error('CTX changed this order price.')
    }
    if (payAmt !== null && (!Number.isFinite(payAmt) || payAmt >= asked + 0.005)) {
      throw new Error('CTX changed this order price.')
    }
    for (const curr of [order.cardFiatCurrency, order.paymentFiatCurrency]) {
      if (curr && curr.trim() !== '' && curr.trim().toUpperCase() !== GIFT_CARD_DEFAULT_CURRENCY) {
        throw new Error('CTX returned an unexpected order currency.')
      }
    }
  }

  static dashPaymentUri(order: CtxOrderJson): string | null {
    return order.paymentUrls?.['DASH.DASH'] ?? null
  }

  static dashDuffs(order: CtxOrderJson): bigint | null {
    if (order.paymentCryptoCurrency?.trim().toUpperCase() !== 'DASH') return null
    const raw = lenientString(order.paymentCryptoAmount)
    return raw ? dashDecimalToDuffs(raw) : null
  }

  static extractRedemption(order: CtxOrderJson): GiftCardRedemption | null {
    const code = lenientString(order.cardNumber ?? order.number)
    const pin = lenientString(order.cardPin ?? order.pin)
    const claimLink = lenientString(order.redeemUrl)
    const barcode = buildGiftCardBarcode(lenientString(order.barcodeType), lenientString(order.barcodeContent))
    const challenge = lenientString(order.redeemUrlChallenge)
    const extras: Array<{ label: string; value: string }> = []
    if (challenge) {
      extras.push({ label: 'Redeem challenge', value: challenge })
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
