import { describe, expect, it } from 'vitest'
import {
  MARKETPLACE_MAX_PRICE_CREDITS,
  MARKETPLACE_MIN_FEE_RESERVE_CREDITS,
} from '../../src/main/src/constants/usernameMarketplace'
import type { MarketplaceName } from '../../src/main/src/types/UsernameMarketplace'
import {
  buildMarketplaceHistory,
  canAffordMarketplacePurchase,
  extractDomainPriceCredits,
  filterMarketplaceByPrefix,
  formatMarketplaceHistoryLabel,
  parseMarketplacePriceDash,
  purchaseReserveCredits,
  sortMarketplaceNames,
  validateBase58Identifier,
} from '../../src/main/src/utils/usernameMarketplace'

const ID_A = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'
const ID_B = 'Bwr4WHCPz5rFVAD87RqTs3izo4zpzwsEdKPWUT1NS1C7'
const ID_C = '43gujrzZgXqcKBiScLa4T8XTDnRhenR9BLx8GWVHjPxF'

function makeName(overrides: Partial<MarketplaceName> = {}): MarketplaceName {
  return {
    documentId: ID_A,
    label: 'Alice',
    normalizedLabel: 'al1ce',
    fullName: 'Alice.dash',
    ownerId: ID_B,
    creatorId: ID_C,
    priceCredits: null,
    createdAtMs: 1_700_000_000_000,
    updatedAtMs: 1_700_000_100_000,
    transferredAtMs: null,
    ...overrides,
  }
}

describe('usernameMarketplace utils', () => {
  describe('extractDomainPriceCredits', () => {
    it('reads positive bigint, integer, and decimal-string prices from $price or price', () => {
      expect(extractDomainPriceCredits({ $price: 250_000_000_000n })).toBe(250_000_000_000n)
      expect(extractDomainPriceCredits({ price: 5000 })).toBe(5000n)
      expect(extractDomainPriceCredits({ $price: '123456789' })).toBe(123_456_789n)
    })

    it('returns null for missing, zero, negative, non-integer, or invalid values', () => {
      expect(extractDomainPriceCredits(null)).toBeNull()
      expect(extractDomainPriceCredits({})).toBeNull()
      expect(extractDomainPriceCredits({ $price: 0n })).toBeNull()
      expect(extractDomainPriceCredits({ price: -10 })).toBeNull()
      expect(extractDomainPriceCredits({ price: 1.5 })).toBeNull()
      expect(extractDomainPriceCredits({ price: 'abc' })).toBeNull()
      expect(extractDomainPriceCredits({ price: MARKETPLACE_MAX_PRICE_CREDITS + 1n })).toBeNull()
    })
  })

  describe('parseMarketplacePriceDash', () => {
    it('parses valid DASH strings into exact credit bigints', () => {
      expect(parseMarketplacePriceDash('1')).toEqual({ credits: 100_000_000_000n, error: null })
      expect(parseMarketplacePriceDash('0.25')).toEqual({ credits: 25_000_000_000n, error: null })
      expect(parseMarketplacePriceDash('0.00000000001')).toEqual({ credits: 1n, error: null })
    })

    it('rejects empty, zero, malformed, too-precise, and overflowing prices', () => {
      expect(parseMarketplacePriceDash('').credits).toBeNull()
      expect(parseMarketplacePriceDash('0').credits).toBeNull()
      expect(parseMarketplacePriceDash('0.000').credits).toBeNull()
      expect(parseMarketplacePriceDash('-1').credits).toBeNull()
      expect(parseMarketplacePriceDash('1.2.3').credits).toBeNull()
      expect(parseMarketplacePriceDash('1.000000000001').credits).toBeNull()
      expect(parseMarketplacePriceDash('9999999999999').credits).toBeNull()
    })
  })

  describe('purchaseReserveCredits and affordability', () => {
    it('adds the document fee reserve to the purchase price', () => {
      expect(purchaseReserveCredits(0n)).toBe(MARKETPLACE_MIN_FEE_RESERVE_CREDITS)
      expect(purchaseReserveCredits(5_000_000_000n)).toBe(5_000_000_000n + MARKETPLACE_MIN_FEE_RESERVE_CREDITS)
    })

    it('throws on negative price or u64 overflow', () => {
      expect(() => purchaseReserveCredits(-1n)).toThrow()
      expect(() => purchaseReserveCredits(MARKETPLACE_MAX_PRICE_CREDITS)).toThrow()
    })

    it('checks affordability and reports exact shortfall', () => {
      const price = 1_000_000_000n
      const required = price + MARKETPLACE_MIN_FEE_RESERVE_CREDITS
      expect(canAffordMarketplacePurchase(required, price)).toEqual({
        ok: true,
        requiredCredits: required,
        shortfallCredits: 0n,
      })
      expect(canAffordMarketplacePurchase(required - 5n, price)).toEqual({
        ok: false,
        requiredCredits: required,
        shortfallCredits: 5n,
      })
    })
  })

  describe('validateBase58Identifier', () => {
    it('accepts valid 32-byte Base58 identifiers and rejects malformed inputs', () => {
      expect(validateBase58Identifier(ID_A)).toBe(true)
      expect(validateBase58Identifier(`  ${ID_B}  `)).toBe(true)
      expect(validateBase58Identifier('')).toBe(false)
      expect(validateBase58Identifier('not-a-valid-id-0OlI')).toBe(false)
      expect(validateBase58Identifier('1111')).toBe(false)
    })
  })

  describe('sorting, deduplication, and prefix filtering', () => {
    const cheap = makeName({ documentId: ID_A, label: 'Zoe', normalizedLabel: 'zoe', priceCredits: 100n })
    const pricey = makeName({ documentId: ID_B, label: 'Alpha', normalizedLabel: 'a1pha', priceCredits: 500n })
    const unpriced = makeName({ documentId: ID_C, label: 'Beta', normalizedLabel: 'beta', priceCredits: null })
    const duplicate = makeName({ documentId: ID_A, label: 'Zoe', normalizedLabel: 'zoe', priceCredits: 100n })

    it('keeps only priced names sorted cheapest first in forSale view', () => {
      expect(sortMarketplaceNames([unpriced, pricey, duplicate, cheap], 'forSale')).toEqual([cheap, pricey])
    })

    it('lists priced names first followed by unpriced names in all view', () => {
      expect(sortMarketplaceNames([unpriced, pricey, cheap, duplicate], 'all')).toEqual([cheap, pricey, unpriced])
    })

    it('filters by normalized or display label prefix case-insensitively', () => {
      expect(filterMarketplaceByPrefix([cheap, pricey, unpriced], 'zo')).toEqual([cheap])
      expect(filterMarketplaceByPrefix([cheap, pricey, unpriced], 'a1')).toEqual([pricey])
      expect(filterMarketplaceByPrefix([cheap, pricey, unpriced], '')).toHaveLength(3)
    })
  })

  describe('history assembly and labels', () => {
    it('builds chronological events from verified document timestamps', () => {
      const name = makeName({
        createdAtMs: 1_000,
        transferredAtMs: 2_000,
        updatedAtMs: 3_000,
        priceCredits: 50_000_000_000n,
      })
      const events = buildMarketplaceHistory(name)
      expect(events).toEqual([
        { kind: 'registered', atMs: 1_000 },
        { kind: 'transferred', atMs: 2_000, from: ID_C, to: ID_B },
        { kind: 'priceSet', atMs: 3_000, priceCredits: 50_000_000_000n },
      ])
      expect(events.map(formatMarketplaceHistoryLabel)).toEqual(['Registered', 'Transferred', 'Price updated'])
      expect(formatMarketplaceHistoryLabel({ kind: 'purchased', atMs: 4_000 })).toBe('Purchased')
    })

    it('omits from when creator matches current owner', () => {
      const name = makeName({
        creatorId: ID_B,
        ownerId: ID_B,
        transferredAtMs: 2_000,
      })
      expect(buildMarketplaceHistory(name)).toContainEqual({
        kind: 'transferred',
        atMs: 2_000,
        from: undefined,
        to: ID_B,
      })
    })
  })
})
