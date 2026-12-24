import { base58 } from '@scure/base'
import type { MarketplaceHistoryEventDto, MarketplaceNameDto, MarketplaceView } from '@renderer/api/types'
import { CREDITS_PER_DASH, DASH_CREDIT_DECIMALS } from '@renderer/constants/balance'
import {
  MARKETPLACE_FEE_RESERVE_CREDITS,
  MARKETPLACE_HISTORY_LABELS,
  MARKETPLACE_MAX_PRICE_CREDITS,
} from '@renderer/constants/dashPayMarketplace'
import type { MarketplacePriceParseResult } from '@renderer/types/DashPayMarketplace'

const IDENTIFIER_BYTE_LENGTH = 32

export function parseMarketplaceDashPrice(input: string): MarketplacePriceParseResult {
  const trimmed = input.trim()
  if (trimmed === '') return { credits: null, error: 'Enter a price' }
  if (/[^0-9.]/.test(trimmed)) return { credits: null, error: 'Invalid number' }
  const parts = trimmed.split('.')
  if (parts.length > 2) return { credits: null, error: 'Invalid number' }
  const [whole = '', fraction = ''] = parts
  if (whole === '' && fraction === '') return { credits: null, error: 'Enter a price' }
  if (fraction.length > DASH_CREDIT_DECIMALS) {
    return { credits: null, error: `Max ${DASH_CREDIT_DECIMALS} decimals` }
  }
  const credits = BigInt(whole || '0') * CREDITS_PER_DASH
    + BigInt(fraction.padEnd(DASH_CREDIT_DECIMALS, '0'))
  if (credits <= 0n) return { credits: null, error: 'Must be greater than 0' }
  if (credits > MARKETPLACE_MAX_PRICE_CREDITS) return { credits: null, error: 'Price too large' }
  return { credits, error: null }
}

export function isValidBase58IdentityId(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length === 0) return false
  try {
    return base58.decode(trimmed).length === IDENTIFIER_BYTE_LENGTH
  } catch {
    return false
  }
}

export function sortAndFilterMarketplace(
  items: readonly MarketplaceNameDto[],
  view: MarketplaceView,
): MarketplaceNameDto[] {
  const seen = new Set<string>()
  const out: MarketplaceNameDto[] = []
  for (const item of items) {
    if (seen.has(item.documentId)) continue
    seen.add(item.documentId)
    if (view === 'forSale' && item.priceCredits == null) continue
    out.push(item)
  }
  return out.sort((a, b) => {
    const aPriced = a.priceCredits != null
    const bPriced = b.priceCredits != null
    if (aPriced !== bPriced) return aPriced ? -1 : 1
    if (a.priceCredits != null && b.priceCredits != null && a.priceCredits !== b.priceCredits) {
      return a.priceCredits < b.priceCredits ? -1 : 1
    }
    if (a.normalizedLabel < b.normalizedLabel) return -1
    if (a.normalizedLabel > b.normalizedLabel) return 1
    return 0
  })
}

export function marketplacePurchaseTotal(priceCredits: bigint): bigint {
  return priceCredits + MARKETPLACE_FEE_RESERVE_CREDITS
}

export function marketplaceHistoryLabel(event: MarketplaceHistoryEventDto): string {
  return MARKETPLACE_HISTORY_LABELS[event.kind] ?? event.kind
}
