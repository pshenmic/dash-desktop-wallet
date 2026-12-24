import {
  GIFT_CARD_DEFAULT_CURRENCY,
  PIGGY_BASE_URL,
  PIGGY_DEFAULT_COUNTRY,
  PIGGY_DEFAULT_STATE,
} from '../../../constants/giftCards'
import type { GiftCardRedemption, GiftCardTokenBlob } from '../../../types/GiftCards'
import {
  effectivePiggyDiscountBps,
  f64ToExactCents,
  isAllowedLogoUrl,
  isPiggyProductExcluded,
  parsePiggyBarcodeLink,
  type RawMerchantOffer,
} from '../../../utils/giftCards'
import { buildProviderUrl, giftCardFetch, GiftCardHttpError } from './http'

interface PiggyEnvelope<T> {
  code: number
  data: T
}

interface PiggyBrand {
  id: string
  name: string
}

interface PiggyProduct {
  id: number
  name: string
  brand_id?: number
  image?: string
  currency: string
  price_type: string
  discount_percentage?: number
  min_denomination?: number
  max_denomination?: number
  denomination?: string
  quantity: number
}

export interface PiggyOrderCard {
  name: string
  claimCode?: string
  claimPin?: string
  claimLink?: string
  barcodelink?: string
  barcodeLink?: string
  answer?: string | number
}

export interface PiggyOrderData {
  orderId: string
  status: string
  payTo?: string
  cards?: PiggyOrderCard[]
}

export class PiggyCardsClient {
  private readonly baseUrl = PIGGY_BASE_URL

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
    const headers: Record<string, string> = { Accept: 'application/json' }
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
      throw new GiftCardHttpError('PiggyCards refused access. Check your code or sign in again.', res.status, res.text)
    }
    if (!res.ok) {
      throw new GiftCardHttpError('PiggyCards declined the request. Check the details and try again.', res.status, res.text)
    }
    try {
      return JSON.parse(res.text) as T
    } catch {
      throw new Error('PiggyCards returned an unexpected response.')
    }
  }

  async signup(email: string): Promise<{ userId: string; generatedPassword?: string }> {
    const res = await this.request<{ userId: string; generatedPassword?: string }>('POST', ['signup'], {
      body: {
        firstName: '',
        lastName: '',
        email,
        country: PIGGY_DEFAULT_COUNTRY,
        state: PIGGY_DEFAULT_STATE,
      },
    })
    if (!res.userId) {
      throw new Error('PiggyCards did not return an account identifier.')
    }
    return res
  }

  async verifyOtp(email: string, otp: string): Promise<string> {
    const res = await this.request<{ generatedPassword?: string }>('POST', ['verify-otp'], {
      body: { email, otp },
    })
    if (!res.generatedPassword) {
      throw new Error('PiggyCards did not complete email verification.')
    }
    return res.generatedPassword
  }

  async login(userId: string, password: string): Promise<GiftCardTokenBlob> {
    const res = await this.request<{ access_token?: string; expires_in?: number }>('POST', ['login'], {
      body: { userId, password },
    })
    if (!res.access_token || !res.expires_in) {
      throw new Error('PiggyCards returned an invalid sign-in response.')
    }
    return {
      accessToken: res.access_token,
      userId,
      password,
      expiresAt: Math.floor(Date.now() / 1000) + Math.min(res.expires_in, 86_400) - 60,
    }
  }

  async fetchCatalog(accessToken: string): Promise<RawMerchantOffer[]> {
    const [brands, productsRes] = await Promise.all([
      this.request<PiggyBrand[]>('GET', ['brands', 'US'], { token: accessToken }),
      this.request<PiggyEnvelope<PiggyProduct[] | null>>('GET', ['giftcards', 'US'], { token: accessToken }),
    ])

    if (productsRes.code < 200 || productsRes.code >= 300) {
      throw new Error('PiggyCards declined the catalog request.')
    }

    const brandNames = new Map<string, string>()
    for (const brand of brands) {
      brandNames.set(String(brand.id), brand.name)
    }

    const offers: RawMerchantOffer[] = []
    for (const raw of productsRes.data ?? []) {
      if (raw.brand_id === undefined || raw.quantity <= 0) continue
      if (raw.currency.trim().toUpperCase() !== GIFT_CARD_DEFAULT_CURRENCY) continue
      const brandId = String(raw.brand_id)
      if (isPiggyProductExcluded(brandId, raw.name)) continue

      const priceType = raw.price_type.trim().toLowerCase()
      let fixedValuesCents: number[] = []
      let minCents: number | null = null
      let maxCents: number | null = null

      if (priceType === 'range') {
        const lo = raw.min_denomination !== undefined ? f64ToExactCents(raw.min_denomination) : null
        const hi = raw.max_denomination !== undefined ? f64ToExactCents(raw.max_denomination) : null
        if (lo === null || hi === null || lo > hi) continue
        minCents = lo
        maxCents = hi
      } else if (priceType === 'fixed' || priceType.startsWith('option')) {
        const parsed = (raw.denomination ?? '')
          .split(',')
          .map(part => Number(part.trim()))
          .map(val => f64ToExactCents(val))
          .filter((v): v is number => v !== null)
        if (parsed.length === 0) continue
        fixedValuesCents = Array.from(new Set(parsed)).sort((a, b) => a - b)
      } else {
        continue
      }

      const discountBps = effectivePiggyDiscountBps(raw.discount_percentage ?? 0)
      const brandName = brandNames.get(brandId) ?? raw.name
      const logoUrl = isAllowedLogoUrl('piggy', raw.image)

      offers.push({
        provider: 'piggy',
        merchantId: brandId,
        name: brandName,
        currency: GIFT_CARD_DEFAULT_CURRENCY,
        productId: raw.id,
        productName: raw.name,
        fixedValuesCents,
        minCents,
        maxCents,
        wholeDollarsOnly: false,
        discountBps,
        instantDelivery: raw.name.toLowerCase().includes('instant delivery'),
        signedIn: true,
        logoUrl,
      })
    }
    return offers
  }

  async createOrder(
    accessToken: string,
    productId: number,
    faceCents: number,
    recipientEmail: string,
  ): Promise<{ id: string; payTo: string | null }> {
    const res = await this.request<{ id: string; payTo?: string }>('POST', ['orders'], {
      token: accessToken,
      body: {
        orders: [
          {
            productId,
            quantity: 1,
            denomination: faceCents / 100,
            currency: GIFT_CARD_DEFAULT_CURRENCY,
          },
        ],
        recipientEmail,
        user: {
          name: 'none',
          ip: '192.168.100.1',
          metadata: {
            registeredSince: '2025-07-01',
            country: PIGGY_DEFAULT_COUNTRY,
            state: PIGGY_DEFAULT_STATE,
          },
        },
      },
    })
    return { id: res.id, payTo: res.payTo ?? null }
  }

  async getOrder(accessToken: string, orderId: string): Promise<PiggyOrderData> {
    const res = await this.request<PiggyEnvelope<PiggyOrderData>>('GET', ['orders', orderId], {
      token: accessToken,
    })
    if (res.code < 200 || res.code >= 300) {
      throw new Error('PiggyCards declined the order lookup.')
    }
    if (res.data.orderId !== orderId) {
      throw new Error('PiggyCards returned a different order.')
    }
    return res.data
  }

  static extractRedemption(order: PiggyOrderData): GiftCardRedemption | null {
    const card = order.cards?.[0]
    if (!card) return null
    const code = card.claimCode?.trim() || null
    const pin = card.claimPin?.trim() || null
    const claimLink = card.claimLink?.trim() || null
    const barcode = parsePiggyBarcodeLink(card.barcodelink ?? card.barcodeLink)
    const extras: Array<{ label: string; value: string }> = []
    if (card.answer !== undefined && card.answer !== null && String(card.answer).trim() !== '') {
      extras.push({ label: 'Answer', value: String(card.answer).trim() })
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
