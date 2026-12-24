import {base58} from '@scure/base'
import {
  MARKETPLACE_CREDITS_PER_DASH,
  MARKETPLACE_DASH_CREDIT_DECIMALS,
  MARKETPLACE_IDENTIFIER_BYTES,
  MARKETPLACE_MAX_PRICE_CREDITS,
  MARKETPLACE_MIN_FEE_RESERVE_CREDITS,
} from '../constants/usernameMarketplace'
import type {
  MarketplaceAffordability,
  MarketplaceHistoryEvent,
  MarketplaceName,
  MarketplaceView,
} from '../types/UsernameMarketplace'

function parsePositiveCredits(raw: unknown): bigint | null {
  if (typeof raw === 'bigint') {
    return raw > 0n && raw <= MARKETPLACE_MAX_PRICE_CREDITS ? raw : null
  }
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw) || raw <= 0) return null
    const value = BigInt(raw)
    return value <= MARKETPLACE_MAX_PRICE_CREDITS ? value : null
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!/^\d+$/.test(trimmed)) return null
    const value = BigInt(trimmed)
    return value > 0n && value <= MARKETPLACE_MAX_PRICE_CREDITS ? value : null
  }
  return null
}

export function extractDomainPriceCredits(properties: unknown): bigint | null {
  if (properties == null || typeof properties !== 'object') return null
  const record = properties as Record<string, unknown>
  return parsePositiveCredits(record.$price ?? record.price)
}

export function parseMarketplacePriceDash(input: string): {credits: bigint | null; error: string | null} {
  const trimmed = input.trim()
  if (trimmed === '') return {credits: null, error: 'Enter a price in DASH'}
  if (/[^0-9.]/.test(trimmed)) return {credits: null, error: 'Enter a valid numeric price'}
  const parts = trimmed.split('.')
  if (parts.length > 2) return {credits: null, error: 'Enter a valid numeric price'}
  const [whole = '', fraction = ''] = parts
  if (whole === '' && fraction === '') return {credits: null, error: 'Enter a price in DASH'}
  if (fraction.length > MARKETPLACE_DASH_CREDIT_DECIMALS) {
    return {credits: null, error: `Maximum ${MARKETPLACE_DASH_CREDIT_DECIMALS} decimal places`}
  }
  const credits = BigInt(whole || '0') * MARKETPLACE_CREDITS_PER_DASH
    + BigInt(fraction.padEnd(MARKETPLACE_DASH_CREDIT_DECIMALS, '0'))
  if (credits <= 0n) return {credits: null, error: 'Price must be greater than 0'}
  if (credits > MARKETPLACE_MAX_PRICE_CREDITS) return {credits: null, error: 'Price exceeds maximum allowed credits'}
  return {credits, error: null}
}

export function purchaseReserveCredits(priceCredits: bigint): bigint {
  if (priceCredits < 0n) {
    throw new Error('Price cannot be negative')
  }
  const total = priceCredits + MARKETPLACE_MIN_FEE_RESERVE_CREDITS
  if (total > MARKETPLACE_MAX_PRICE_CREDITS) {
    throw new Error('Price overflow')
  }
  return total
}

export function canAffordMarketplacePurchase(
  balanceCredits: bigint,
  priceCredits: bigint,
): MarketplaceAffordability {
  const requiredCredits = purchaseReserveCredits(priceCredits)
  if (balanceCredits >= requiredCredits) {
    return {ok: true, requiredCredits, shortfallCredits: 0n}
  }
  return {ok: false, requiredCredits, shortfallCredits: requiredCredits - balanceCredits}
}

export function validateBase58Identifier(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length === 0) return false
  try {
    return base58.decode(trimmed).length === MARKETPLACE_IDENTIFIER_BYTES
  } catch {
    return false
  }
}

export function compareMarketplaceByPrice(a: MarketplaceName, b: MarketplaceName): number {
  const aPriced = a.priceCredits != null
  const bPriced = b.priceCredits != null
  if (aPriced !== bPriced) return aPriced ? -1 : 1
  if (a.priceCredits != null && b.priceCredits != null && a.priceCredits !== b.priceCredits) {
    return a.priceCredits < b.priceCredits ? -1 : 1
  }
  if (a.normalizedLabel < b.normalizedLabel) return -1
  if (a.normalizedLabel > b.normalizedLabel) return 1
  return 0
}

export function sortMarketplaceNames(items: readonly MarketplaceName[], view: MarketplaceView): MarketplaceName[] {
  const seen = new Set<string>()
  const deduped: MarketplaceName[] = []
  for (const item of items) {
    if (seen.has(item.documentId)) continue
    seen.add(item.documentId)
    if (view === 'forSale' && item.priceCredits == null) continue
    deduped.push(item)
  }
  return deduped.sort(compareMarketplaceByPrice)
}

export function filterMarketplaceByPrefix(
  items: readonly MarketplaceName[],
  normalizedPrefix: string,
): MarketplaceName[] {
  const needle = normalizedPrefix.trim().toLowerCase()
  if (needle === '') return [...items]
  return items.filter(item =>
    item.normalizedLabel.toLowerCase().startsWith(needle)
    || item.label.toLowerCase().startsWith(needle))
}

export function buildMarketplaceHistory(name: MarketplaceName): MarketplaceHistoryEvent[] {
  const events: MarketplaceHistoryEvent[] = []
  if (name.createdAtMs != null) {
    events.push({kind: 'registered', atMs: name.createdAtMs})
  }
  if (name.transferredAtMs != null) {
    events.push({
      kind: 'transferred',
      atMs: name.transferredAtMs,
      from: name.creatorId != null && name.creatorId !== name.ownerId ? name.creatorId : undefined,
      to: name.ownerId,
    })
  }
  if (name.priceCredits != null && name.updatedAtMs != null) {
    events.push({
      kind: 'priceSet',
      atMs: name.updatedAtMs,
      priceCredits: name.priceCredits,
    })
  }
  return events.sort((a, b) => a.atMs - b.atMs)
}

export function formatMarketplaceHistoryLabel(event: MarketplaceHistoryEvent): string {
  switch (event.kind) {
    case 'registered':
      return 'Registered'
    case 'priceSet':
      return 'Price updated'
    case 'purchased':
      return 'Purchased'
    case 'transferred':
      return 'Transferred'
  }
}
