import type { GiftCardCatalogItemDto, GiftCardProviderOfferDto } from '@renderer/api/types'
import { GIFT_CARDS_FAVORITES_PREFIX, type GiftCardCategory } from '@renderer/constants/giftCards'

const MONOGRAM_TONES = [
  'bg-dash-brand/14 text-dash-brand dark:bg-dash-mint/14 dark:text-dash-mint',
  'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  'bg-amber-500/14 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  'bg-violet-500/14 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
  'bg-sky-500/14 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
] as const

export function formatGiftCardMoney(cents: number, currency = 'USD'): string {
  const code = (currency || 'USD').toUpperCase()
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(cents / 100)
  } catch {
    return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`
  }
}

export function formatDiscountPercent(bps: number | null): string | null {
  if (bps === null || bps === 0) return null
  const pct = Math.abs(bps) / 100
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  return bps > 0 ? `${text}% off` : `+${text}% fee`
}

export function merchantInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function monogramToneClass(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0
  }
  return MONOGRAM_TONES[Math.abs(hash) % MONOGRAM_TONES.length]
}

export function formatRangeLabel(item: GiftCardCatalogItemDto): string {
  if (item.minCents !== null && item.maxCents !== null) {
    if (item.minCents === item.maxCents) return formatGiftCardMoney(item.minCents, item.currency)
    return `${formatGiftCardMoney(item.minCents, item.currency)} – ${formatGiftCardMoney(item.maxCents, item.currency)}`
  }
  if (item.fixedValuesCents.length > 0) {
    const first = formatGiftCardMoney(item.fixedValuesCents[0], item.currency)
    if (item.fixedValuesCents.length === 1) return first
    const last = formatGiftCardMoney(item.fixedValuesCents[item.fixedValuesCents.length - 1], item.currency)
    return `${first} – ${last}`
  }
  return 'Custom amount'
}

export function inferMerchantCategory(name: string): Exclude<GiftCardCategory, 'All' | 'Favorites'> {
  const lower = name.toLowerCase()
  if (/(uber|lyft|airbnb|delta|southwest|airline|hotel|marriott|hilton|expedia|shell|chevron|bp|fuel)/.test(lower)) {
    return 'Travel'
  }
  if (/(starbucks|chipotle|doordash|ubereats|domino|pizza|subway|dunkin|mcdonald|panera|olive garden|dining|cafe|coffee|burger|taco)/.test(lower)) {
    return 'Food'
  }
  if (/(steam|xbox|playstation|nintendo|roblox|twitch|epic|gamestop|riot|ea )/.test(lower)) {
    return 'Gaming'
  }
  return 'Retail'
}

export function pickBestOfferClient(
  offers: readonly GiftCardProviderOfferDto[],
  faceCents: number,
): GiftCardProviderOfferDto | null {
  const eligible = offers.filter(o => {
    if (o.fixedValuesCents.includes(faceCents)) return true
    if (o.minCents !== null && o.maxCents !== null) {
      if (faceCents < o.minCents || faceCents > o.maxCents) return false
      if (o.wholeDollarsOnly && faceCents % 100 !== 0) return false
      return true
    }
    return o.fixedValuesCents.length === 0
  })

  if (eligible.length === 0) return null

  return [...eligible].sort((a, b) => {
    const tier = (o: GiftCardProviderOfferDto) => (o.discountBps === null ? 1 : o.discountBps < 0 ? 2 : 0)
    const ta = tier(a)
    const tb = tier(b)
    if (ta !== tb) return ta - tb
    if (a.discountBps !== null && b.discountBps !== null && b.discountBps !== a.discountBps) {
      return b.discountBps - a.discountBps
    }
    if (a.signedIn !== b.signedIn) return a.signedIn ? -1 : 1
    return 0
  })[0]
}

export function parseUsdInputToCents(raw: string): number | null {
  const trimmed = raw.replace(/[$,\s]/g, '')
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(trimmed)) return null
  const cents = Math.round(Number(trimmed) * 100)
  return cents > 0 ? cents : null
}

export function formatRemainingSeconds(expiresAtSecs: number | null, nowMs: number): string | null {
  if (!expiresAtSecs) return null
  const secs = Math.max(0, Math.ceil((expiresAtSecs * 1000 - nowMs) / 1000))
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function loadGiftCardFavorites(walletId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(`${GIFT_CARDS_FAVORITES_PREFIX}${walletId}`)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((v): v is string => typeof v === 'string'))
  } catch {
    return new Set()
  }
}

export function saveGiftCardFavorites(walletId: string, favorites: Set<string>): void {
  try {
    window.localStorage.setItem(
      `${GIFT_CARDS_FAVORITES_PREFIX}${walletId}`,
      JSON.stringify(Array.from(favorites)),
    )
  } catch {
    // Ignore storage quota errors.
  }
}
