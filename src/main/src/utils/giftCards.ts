import {
  GIFT_CARD_LOGO_ALLOWED_HOSTS,
  GIFT_CARD_MANUAL_ALIASES,
  GIFT_CARD_MAX_BARCODE_LEN,
  GIFT_CARD_MAX_CENTS,
  GIFT_CARD_MIN_CENTS,
  GIFT_CARD_PROVIDER_RANK,
  PIGGY_EXCLUDED_PRODUCTS,
  PIGGY_SERVICE_FEE_BPS,
} from '../constants/giftCards'
import type {
  GiftCardBarcode,
  GiftCardBarcodeFormat,
  GiftCardCatalogItem,
  GiftCardProviderId,
  GiftCardProviderOffer,
  GiftCardSelectedOffer,
} from '../types/GiftCards'
import type { Network } from '../types/Network'
import { classifyPaymentAddress, parseDashAmountToDuffs } from './bip21'

const ALWAYS_COUNTRY_SUFFIX_RE =
  /\s*(?:\((?:us|usa|uk|de|fr|es|it|ca|au|br|mx|jp|nl|se|ch|pl|in|sg)\)|\b(?:usd|usa|united states|united kingdom)\b)\s*$/i
const UPPER_US_UK_SUFFIX_RE = /\s+\b(?:US|UK)\b\s*$/
const BARE_COUNTRY_SUFFIX_RE =
  /\s+\b(?:germany|canada|france|spain|italy|netherlands|sweden|switzerland|austria|belgium|ireland|portugal|poland|norway|denmark|finland|australia|new zealand|brazil|mexico|argentina|colombia|japan|singapore|india|philippines|south africa)\b\s*$/i
const BRAND_COUNTRY_PREFIX_RE =
  /^(?:air|bank\s+of|royal|national|visit|discover|made\s+in|taste\s+of|best\s+of|club|team)$/i

export function cleanMerchantName(raw: string): string {
  let name = raw
    .replace(/&amp;/gi, '&')
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
  for (;;) {
    let next = name
      .replace(/\s*\((?:same day|instant) delivery\)\s*$/i, '')
      .replace(ALWAYS_COUNTRY_SUFFIX_RE, '')
      .replace(UPPER_US_UK_SUFFIX_RE, '')
      .replace(/-usa$/i, '')
      .replace(/[®™]+$/g, '')
      .trim()
    const withoutCountry = next.replace(BARE_COUNTRY_SUFFIX_RE, '').trim()
    if (withoutCountry && withoutCountry !== next && !BRAND_COUNTRY_PREFIX_RE.test(withoutCountry)) {
      next = withoutCountry
    }
    if (next === name) break
    name = next
  }
  return name || raw.trim()
}

export function merchantMatchKey(raw: string): string {
  const cleaned = cleanMerchantName(raw)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  return Object.prototype.hasOwnProperty.call(GIFT_CARD_MANUAL_ALIASES, cleaned)
    ? GIFT_CARD_MANUAL_ALIASES[cleaned]
    : cleaned
}

export function effectivePiggyDiscountBps(rawPercent: number): number {
  const safe = Number.isFinite(rawPercent) ? rawPercent : 0
  const rawBps = Math.max(0, Math.min(10_000, Math.round(safe * 100)))
  return Math.max(-PIGGY_SERVICE_FEE_BPS, Math.min(9_999, rawBps - PIGGY_SERVICE_FEE_BPS))
}

export function isPiggyProductExcluded(brandId: string, productName: string): boolean {
  return PIGGY_EXCLUDED_PRODUCTS.some(([b, fragment]) => b === brandId && productName.includes(fragment))
}

export function discountedCents(faceCents: number, discountBps: number): number {
  if (discountBps === 0) return faceCents
  const factor = 10_000 - discountBps
  return Math.max(1, Math.round((faceCents * factor) / 10_000))
}

export interface RawMerchantOffer {
  provider: GiftCardProviderId
  merchantId: string
  name: string
  currency: string
  productId?: number
  productName?: string
  fixedValuesCents: number[]
  minCents: number | null
  maxCents: number | null
  wholeDollarsOnly: boolean
  discountBps: number | null
  instantDelivery: boolean
  signedIn: boolean
  logoUrl?: string | null
}

function minOpt(a: number | null, b: number | null): number | null {
  if (a === null) return b
  if (b === null) return a
  return Math.min(a, b)
}

function maxOpt(a: number | null, b: number | null): number | null {
  if (a === null) return b
  if (b === null) return a
  return Math.max(a, b)
}

export function isAllowedLogoUrl(provider: GiftCardProviderId, rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'https:' || parsed.port !== '' || parsed.username || parsed.password || parsed.hash) {
      return null
    }
    const rules = GIFT_CARD_LOGO_ALLOWED_HOSTS[provider]
    const ok = rules.some(rule => parsed.hostname === rule.host && parsed.pathname.startsWith(rule.pathPrefix))
    return ok ? parsed.toString() : null
  } catch {
    return null
  }
}

export function mergeGiftCardCatalog(rawOffers: readonly RawMerchantOffer[]): GiftCardCatalogItem[] {
  const byKey = new Map<string, GiftCardCatalogItem>()

  for (const raw of rawOffers) {
    const cleanedName = cleanMerchantName(raw.name)
    const key = merchantMatchKey(cleanedName)
    if (!key) continue
    const currency = (raw.currency || 'USD').trim().toUpperCase()
    const mapKey = currency === 'USD' ? key : `${key}:${currency}`

    const offer: GiftCardProviderOffer = {
      provider: raw.provider,
      merchantId: raw.merchantId,
      productId: raw.productId,
      productName: raw.productName,
      currency,
      fixedValuesCents: [...raw.fixedValuesCents].sort((a, b) => a - b),
      minCents: raw.minCents,
      maxCents: raw.maxCents,
      wholeDollarsOnly: raw.wholeDollarsOnly,
      discountBps: raw.discountBps,
      instantDelivery: raw.instantDelivery,
      signedIn: raw.signedIn,
      logoUrl: isAllowedLogoUrl(raw.provider, raw.logoUrl),
    }

    const existing = byKey.get(mapKey)
    const hasRange = offer.minCents !== null && offer.maxCents !== null
    const hasFixed = offer.fixedValuesCents.length > 0

    if (!existing) {
      byKey.set(mapKey, {
        key: mapKey,
        name: cleanedName,
        currency,
        bestDiscountBps: offer.discountBps,
        minCents: hasRange ? offer.minCents : hasFixed ? offer.fixedValuesCents[0] : null,
        maxCents: hasRange
          ? offer.maxCents
          : hasFixed
            ? offer.fixedValuesCents[offer.fixedValuesCents.length - 1]
            : null,
        fixedValuesCents: [...offer.fixedValuesCents],
        hasRange,
        hasFixed,
        wholeDollarsOnly: hasRange && offer.wholeDollarsOnly,
        logoUrl: offer.logoUrl ?? null,
        offers: [offer],
      })
      continue
    }

    existing.offers.push(offer)
    if (offer.discountBps !== null) {
      existing.bestDiscountBps =
        existing.bestDiscountBps === null
          ? offer.discountBps
          : Math.max(existing.bestDiscountBps, offer.discountBps)
    }
    const mergedFixed = new Set([...existing.fixedValuesCents, ...offer.fixedValuesCents])
    existing.fixedValuesCents = Array.from(mergedFixed).sort((a, b) => a - b)
    existing.hasFixed = existing.hasFixed || hasFixed
    if (hasRange) {
      if (!existing.hasRange) {
        existing.wholeDollarsOnly = offer.wholeDollarsOnly
      } else {
        existing.wholeDollarsOnly = existing.wholeDollarsOnly && offer.wholeDollarsOnly
      }
      existing.hasRange = true
      existing.minCents = minOpt(existing.minCents, offer.minCents)
      existing.maxCents = maxOpt(existing.maxCents, offer.maxCents)
    } else if (hasFixed) {
      existing.minCents = minOpt(existing.minCents, offer.fixedValuesCents[0])
      existing.maxCents = maxOpt(existing.maxCents, offer.fixedValuesCents[offer.fixedValuesCents.length - 1])
    }
    if (!existing.logoUrl && offer.logoUrl) {
      existing.logoUrl = offer.logoUrl
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const da = a.bestDiscountBps ?? -10_000
    const db = b.bestDiscountBps ?? -10_000
    if (db !== da) return db - da
    return a.name.localeCompare(b.name)
  })
}

export function validateGiftCardDenomination(
  offer: Pick<GiftCardProviderOffer, 'fixedValuesCents' | 'minCents' | 'maxCents' | 'wholeDollarsOnly'>,
  faceCents: number,
): { valid: boolean; reason?: string } {
  if (!Number.isInteger(faceCents) || faceCents < GIFT_CARD_MIN_CENTS) {
    return { valid: false, reason: `Minimum amount is $${(GIFT_CARD_MIN_CENTS / 100).toFixed(2)}.` }
  }
  if (faceCents > GIFT_CARD_MAX_CENTS) {
    return { valid: false, reason: `Maximum amount is $${(GIFT_CARD_MAX_CENTS / 100).toFixed(2)}.` }
  }

  const fixedMatch = offer.fixedValuesCents.includes(faceCents)
  const hasRange = offer.minCents !== null && offer.maxCents !== null
  if (fixedMatch) {
    return { valid: true }
  }
  if (hasRange) {
    if (faceCents < offer.minCents!) {
      return { valid: false, reason: `Minimum amount is $${(offer.minCents! / 100).toFixed(2)}.` }
    }
    if (faceCents > offer.maxCents!) {
      return { valid: false, reason: `Maximum amount is $${(offer.maxCents! / 100).toFixed(2)}.` }
    }
    if (offer.wholeDollarsOnly && faceCents % 100 !== 0) {
      return { valid: false, reason: 'Enter a whole dollar amount.' }
    }
    return { valid: true }
  }

  if (offer.fixedValuesCents.length > 0) {
    return { valid: false, reason: 'Select one of the available denominations.' }
  }
  return { valid: true }
}

function offerTier(offer: GiftCardSelectedOffer): number {
  if (offer.discountBps === null) return 1
  if (offer.discountBps < 0) return 2
  return 0
}

export function pickOffersForAmount(
  offers: readonly GiftCardProviderOffer[],
  faceCents: number,
): GiftCardSelectedOffer[] {
  const eligible: GiftCardSelectedOffer[] = []
  for (const offer of offers) {
    const check = validateGiftCardDenomination(offer, faceCents)
    if (!check.valid) continue
    eligible.push({
      provider: offer.provider,
      merchantId: offer.merchantId,
      productId: offer.productId,
      discountBps: offer.discountBps,
      paymentCents: offer.discountBps !== null ? discountedCents(faceCents, offer.discountBps) : null,
      instantDelivery: offer.instantDelivery,
      signedIn: offer.signedIn,
    })
  }

  return eligible.sort((a, b) => {
    const ta = offerTier(a)
    const tb = offerTier(b)
    if (ta !== tb) return ta - tb
    if (a.discountBps !== null && b.discountBps !== null && b.discountBps !== a.discountBps) {
      return b.discountBps - a.discountBps
    }
    if (a.signedIn !== b.signedIn) return a.signedIn ? -1 : 1
    if (a.instantDelivery !== b.instantDelivery) return a.instantDelivery ? -1 : 1
    return GIFT_CARD_PROVIDER_RANK[a.provider] - GIFT_CARD_PROVIDER_RANK[b.provider]
  })
}

export function pickBestOfferForAmount(
  offers: readonly GiftCardProviderOffer[],
  faceCents: number,
): GiftCardSelectedOffer | null {
  return pickOffersForAmount(offers, faceCents)[0] ?? null
}

export function sanitizeGiftCardEmail(raw: string): string {
  const email = raw.trim()
  if (
    email.length === 0 ||
    email.length > 254 ||
    /[\s\u0000-\u001f\u007f]/.test(email)
  ) {
    throw new Error('Enter a valid email address.')
  }
  const at = email.indexOf('@')
  if (at <= 0 || email.indexOf('@', at + 1) !== -1) {
    throw new Error('Enter a valid email address.')
  }
  const domain = email.slice(at + 1)
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) {
    throw new Error('Enter a valid email address.')
  }
  return email
}

export interface ParsedGiftInvoice {
  address: string
  duffs: bigint
}

// Strict parser for provider-returned `dash:` invoices: rejects fragments,
// BIP-72 `r=` redirects, duplicate amounts, zero/non-positive amounts, and
// addresses belonging to the wrong network.
export function parseGiftInvoiceUri(uri: string, network: Network): ParsedGiftInvoice {
  const invalid = () => new Error('The provider did not return a valid DASH payment invoice.')
  const trimmed = uri.trim()
  if (trimmed.length < 6 || trimmed.slice(0, 5).toLowerCase() !== 'dash:' || trimmed.includes('#')) {
    throw invalid()
  }
  const afterScheme = trimmed.slice(5)
  const qIndex = afterScheme.indexOf('?')
  if (qIndex <= 0) {
    throw invalid()
  }
  const address = afterScheme.slice(0, qIndex).trim()
  const query = afterScheme.slice(qIndex + 1)
  if (classifyPaymentAddress(address, network) !== 'core') {
    throw invalid()
  }

  let amountRaw: string | null = null
  for (const pair of query.split('&')) {
    if (!pair) continue
    const eq = pair.indexOf('=')
    const key = eq === -1 ? pair : pair.slice(0, eq)
    const val = eq === -1 ? '' : pair.slice(eq + 1)
    if (!key || !/^[a-zA-Z0-9_-]+$/.test(key) || key === 'r' || key === 'req-r') {
      throw invalid()
    }
    if (key === 'amount' || key === 'req-amount') {
      if (amountRaw !== null) throw invalid()
      if (!/^\d+(?:\.\d{1,8})?$/.test(val)) throw invalid()
      amountRaw = val
    }
  }

  if (amountRaw === null) throw invalid()
  const duffs = parseDashAmountToDuffs(amountRaw)
  if (duffs === null || duffs <= 0n) throw invalid()
  return { address, duffs }
}

export function normalizeBarcodeFormat(rawKind: string | null | undefined): GiftCardBarcodeFormat {
  if (!rawKind) return 'other'
  const norm = rawKind.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
  switch (norm) {
    case 'code128':
    case 'code128a':
    case 'code128b':
    case 'code128c':
      return 'code128'
    case 'code39':
      return 'code39'
    case 'ean13':
      return 'ean13'
    case 'upca':
    case 'upc':
      return 'upca'
    case 'qr':
    case 'qrcode':
      return 'qr'
    default:
      return 'other'
  }
}

export function buildGiftCardBarcode(rawKind: string | null | undefined, rawContent: string | null | undefined): GiftCardBarcode | null {
  if (!rawContent) return null
  const content = rawContent.trim()
  if (
    content.length === 0 ||
    content.length > GIFT_CARD_MAX_BARCODE_LEN ||
    /[\u0000-\u001f\u007f]/.test(content)
  ) {
    return null
  }
  return {
    format: normalizeBarcodeFormat(rawKind),
    content,
  }
}

export function parsePiggyBarcodeLink(link: string | null | undefined): GiftCardBarcode | null {
  if (!link) return null
  try {
    const parsed = new URL(link.trim())
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'piggy.cards') return null
    if (parsed.searchParams.get('route') !== 'tool/barcode') return null
    const type = parsed.searchParams.get('type')
    const rawText = parsed.searchParams.get('text')
    if (!type || !rawText) return null
    const cleaned = rawText.replace(/[\s-]+/g, '')
    return buildGiftCardBarcode(type, cleaned)
  } catch {
    return null
  }
}

export function dashDecimalToDuffs(text: string): bigint | null {
  const trimmed = text.trim()
  if (!/^\d+(?:\.\d{1,8})?$/.test(trimmed)) return null
  const duffs = parseDashAmountToDuffs(trimmed)
  return duffs !== null && duffs > 0n ? duffs : null
}

export function f64ToExactCents(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const cents = Math.round(value * 100)
  if (cents < 1 || cents > GIFT_CARD_MAX_CENTS) return null
  return Math.abs(cents / 100 - value) < 0.000_001 ? cents : null
}
