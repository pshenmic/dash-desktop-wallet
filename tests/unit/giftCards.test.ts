import { describe, expect, it } from 'vitest'
import {
  buildGiftCardBarcode,
  cleanMerchantName,
  dashDecimalToDuffs,
  discountedCents,
  effectivePiggyDiscountBps,
  isAllowedLogoUrl,
  isPiggyProductExcluded,
  merchantMatchKey,
  mergeGiftCardCatalog,
  parseGiftInvoiceUri,
  parsePiggyBarcodeLink,
  pickBestOfferForAmount,
  sanitizeGiftCardEmail,
  validateGiftCardDenomination,
} from '../../src/main/src/utils/giftCards'

describe('gift card utilities', () => {
  it('cleans merchant names and computes canonical alias keys', () => {
    expect(cleanMerchantName('Amazon.com (US)®')).toBe('Amazon.com')
    expect(merchantMatchKey('Amazon.com (US)')).toBe('amazon')
    expect(merchantMatchKey('The Home Depot')).toBe('home depot')
    expect(merchantMatchKey("Domino's Pizza (Instant Delivery)")).toBe('dominos')
    expect(merchantMatchKey('T.J. Maxx')).toBe('tj maxx')
  })

  it('deducts PiggyCards 1.5% service fee from raw discount percent', () => {
    expect(effectivePiggyDiscountBps(5)).toBe(350)
    expect(effectivePiggyDiscountBps(1.5)).toBe(0)
    expect(effectivePiggyDiscountBps(0.5)).toBe(-100)
    expect(effectivePiggyDiscountBps(0)).toBe(-150)
    expect(effectivePiggyDiscountBps(Number.NaN)).toBe(-150)
  })

  it('filters excluded PiggyCards products', () => {
    expect(isPiggyProductExcluded('174', 'Xbox Live Gold 12 Months')).toBe(true)
    expect(isPiggyProductExcluded('174', 'Xbox Game Pass Ultimate')).toBe(true)
    expect(isPiggyProductExcluded('174', 'Steam Wallet')).toBe(false)
    expect(isPiggyProductExcluded('999', 'Xbox Live')).toBe(false)
  })

  it('merges offers across providers and keeps the best discount and bounds', () => {
    const merged = mergeGiftCardCatalog([
      {
        provider: 'ctx',
        merchantId: 'ctx-amzn',
        name: 'Amazon.com (US)',
        currency: 'USD',
        fixedValuesCents: [2500, 5000],
        minCents: null,
        maxCents: null,
        wholeDollarsOnly: false,
        discountBps: 300,
        instantDelivery: true,
        signedIn: true,
        logoUrl: 'https://ctx-spend.s3.us-west-2.amazonaws.com/amzn.png',
      },
      {
        provider: 'piggy',
        merchantId: 'pg-amzn',
        productId: 42,
        name: 'Amazon',
        currency: 'USD',
        fixedValuesCents: [],
        minCents: 1000,
        maxCents: 50000,
        wholeDollarsOnly: false,
        discountBps: effectivePiggyDiscountBps(6),
        instantDelivery: true,
        signedIn: true,
        logoUrl: 'https://evil.example/logo.png',
      },
      {
        provider: 'cardsrelay',
        merchantId: 'cr-sbux',
        name: 'Starbucks',
        currency: 'USD',
        fixedValuesCents: [1500, 2500],
        minCents: null,
        maxCents: null,
        wholeDollarsOnly: false,
        discountBps: 200,
        instantDelivery: true,
        signedIn: false,
      },
    ])

    expect(merged).toHaveLength(2)
    const amazon = merged.find(m => m.key === 'amazon')!
    expect(amazon.offers).toHaveLength(2)
    expect(amazon.bestDiscountBps).toBe(450)
    expect(amazon.minCents).toBe(1000)
    expect(amazon.maxCents).toBe(50000)
    expect(amazon.hasFixed).toBe(true)
    expect(amazon.hasRange).toBe(true)
    expect(amazon.logoUrl).toBe('https://ctx-spend.s3.us-west-2.amazonaws.com/amzn.png')
    expect(amazon.offers.find(o => o.provider === 'piggy')?.logoUrl).toBeNull()
  })

  it('picks the best eligible offer for a requested amount', () => {
    const best = pickBestOfferForAmount(
      [
        {
          provider: 'ctx',
          merchantId: 'c1',
          currency: 'USD',
          fixedValuesCents: [2500],
          minCents: null,
          maxCents: null,
          wholeDollarsOnly: false,
          discountBps: 250,
          instantDelivery: true,
          signedIn: true,
        },
        {
          provider: 'piggy',
          merchantId: 'p1',
          productId: 7,
          currency: 'USD',
          fixedValuesCents: [],
          minCents: 1000,
          maxCents: 10000,
          wholeDollarsOnly: false,
          discountBps: 450,
          instantDelivery: true,
          signedIn: true,
        },
        {
          provider: 'bitrefill',
          merchantId: 'b1',
          currency: 'USD',
          fixedValuesCents: [2500],
          minCents: null,
          maxCents: null,
          wholeDollarsOnly: false,
          discountBps: null,
          instantDelivery: true,
          signedIn: true,
        },
      ],
      2500,
    )

    expect(best?.provider).toBe('piggy')
    expect(best?.paymentCents).toBe(discountedCents(2500, 450))
    expect(best?.paymentCents).toBe(2388)
  })

  it('validates fixed and range denominations up to $2,500', () => {
    const rangeOffer = {
      fixedValuesCents: [],
      minCents: 500,
      maxCents: 250_000,
      wholeDollarsOnly: true,
    }
    expect(validateGiftCardDenomination(rangeOffer, 500).valid).toBe(true)
    expect(validateGiftCardDenomination(rangeOffer, 250_000).valid).toBe(true)
    expect(validateGiftCardDenomination(rangeOffer, 499).valid).toBe(false)
    expect(validateGiftCardDenomination(rangeOffer, 250_100).valid).toBe(false)
    expect(validateGiftCardDenomination(rangeOffer, 550).valid).toBe(false)

    const fixedOffer = {
      fixedValuesCents: [1000, 2500, 5000],
      minCents: null,
      maxCents: null,
      wholeDollarsOnly: false,
    }
    expect(validateGiftCardDenomination(fixedOffer, 2500).valid).toBe(true)
    expect(validateGiftCardDenomination(fixedOffer, 3000).valid).toBe(false)
  })

  it('parses and verifies dash payment invoices strictly', () => {
    const validMainnet = parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0.25000000', 'mainnet')
    expect(validMainnet.address).toBe('XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg')
    expect(validMainnet.duffs).toBe(25_000_000n)

    expect(() =>
      parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0.25', 'testnet'),
    ).toThrow()
    expect(() =>
      parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0', 'mainnet'),
    ).toThrow()
    expect(() =>
      parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0.25&r=https://evil.example', 'mainnet'),
    ).toThrow()
    expect(() =>
      parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0.25#frag', 'mainnet'),
    ).toThrow()
    expect(() =>
      parseGiftInvoiceUri('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=0.25&amount=0.25', 'mainnet'),
    ).toThrow()
  })

  it('enforces logo host allowlists and barcode parsing', () => {
    expect(isAllowedLogoUrl('ctx', 'https://ctx-spend.s3.us-west-2.amazonaws.com/a/b.png')).not.toBeNull()
    expect(isAllowedLogoUrl('ctx', 'http://ctx-spend.s3.us-west-2.amazonaws.com/a/b.png')).toBeNull()
    expect(isAllowedLogoUrl('cardsrelay', 'https://assets.cardsrelay.com/logo.png')).not.toBeNull()
    expect(isAllowedLogoUrl('cardsrelay', 'https://evil.example/logo.png')).toBeNull()

    expect(buildGiftCardBarcode('code-128', '600649123456')).toEqual({
      format: 'code128',
      content: '600649123456',
    })
    expect(
      parsePiggyBarcodeLink('https://piggy.cards/index.php?route=tool/barcode&type=code-128&text=1234-5678'),
    ).toEqual({ format: 'code128', content: '12345678' })
    expect(
      parsePiggyBarcodeLink('https://evil.example/index.php?route=tool/barcode&type=code-128&text=1234'),
    ).toBeNull()
  })

  it('sanitizes emails and parses DASH decimals', () => {
    expect(sanitizeGiftCardEmail('  user@example.com  ')).toBe('user@example.com')
    expect(() => sanitizeGiftCardEmail('not-an-email')).toThrow()
    expect(() => sanitizeGiftCardEmail('a@b')).toThrow()
    expect(dashDecimalToDuffs('1.23456789')).toBe(123_456_789n)
    expect(dashDecimalToDuffs('0')).toBeNull()
    expect(dashDecimalToDuffs('1.123456789')).toBeNull()
  })
})
