import { describe, expect, it } from 'vitest'
import {
  classifyPaymentAddress,
  extractDeepLinkUri,
  formatPaymentUri,
  parseDashAmountToDuffs,
  parsePaymentUri,
  redactPaymentUri,
  stripDisplayControls,
} from '../../src/main/src/utils/bip21'

const MAINNET_ADDR = 'XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg'
const TESTNET_PLATFORM_ADDR = 'tdash1kpauhq3lu52qdjqzxtx34wr4zsxangwrg5ddkfkq'
const MAINNET_SHIELDED =
  'dash1zrlpvqcgyx2rag5d5rkhq0wy69hz3q37xe54xlrreqgp8htpv3gmm2l52gznxha0fd3kq9s4l67rj'
const TESTNET_SHIELDED =
  'tdash1zrlpvqcgyx2rag5d5rkhq0wy69hz3q37xe54xlrreqgp8htpv3gmm2l52gznxha0fd3kq9s9zx9et'

describe('bip21 utilities', () => {
  it('parses a valid mainnet dash: URI with amount, label, message, and user', () => {
    const uri = `dash:${MAINNET_ADDR}?amount=1.25&label=Coffee%20Shop&message=Order%20%2342&user=alice`
    const result = parsePaymentUri(uri, 'mainnet')
    expect(result).toEqual({
      kind: 'accepted',
      uri: {
        address: MAINNET_ADDR,
        addressClass: 'core',
        amountDuffs: 125_000_000n,
        label: 'Coffee Shop',
        message: 'Order #42',
        memo: null,
        user: 'alice',
      },
    })
  })

  it('supports pay: scheme, trailing slash, and case-insensitive scheme', () => {
    const result = parsePaymentUri(`PAY:${MAINNET_ADDR}/?amount=0.5`, 'mainnet')
    expect(result.kind).toBe('accepted')
    if (result.kind === 'accepted') {
      expect(result.uri.address).toBe(MAINNET_ADDR)
      expect(result.uri.amountDuffs).toBe(50_000_000n)
    }
  })

  it('rejects dash:// double-slash URIs and non-payment schemes', () => {
    expect(parsePaymentUri(`dash://${MAINNET_ADDR}`, 'mainnet')).toEqual({
      kind: 'rejected',
      reason: 'doubleSlash',
    })
    expect(parsePaymentUri('mailto:alice@example.com', 'mainnet')).toEqual({
      kind: 'rejected',
      reason: 'notDashUri',
    })
    expect(parsePaymentUri('   ', 'mainnet')).toEqual({
      kind: 'rejected',
      reason: 'notDashUri',
    })
  })

  it('rejects addresses from the wrong network', () => {
    const result = parsePaymentUri(`dash:${MAINNET_ADDR}`, 'testnet')
    expect(result.kind).toBe('rejected')
    if (result.kind === 'rejected') {
      expect(result.reason).toBe('invalidAddress')
    }
  })

  it('rejects unknown req- parameters and allows known req- parameters', () => {
    const unknown = parsePaymentUri(`dash:${MAINNET_ADDR}?req-custom=1`, 'mainnet')
    expect(unknown.kind).toBe('rejected')
    if (unknown.kind === 'rejected') {
      expect(unknown.reason).toBe('unparsable')
    }

    const known = parsePaymentUri(`dash:${MAINNET_ADDR}?req-amount=0.1&req-label=Rent`, 'mainnet')
    expect(known.kind).toBe('accepted')
    if (known.kind === 'accepted') {
      expect(known.uri.amountDuffs).toBe(10_000_000n)
      expect(known.uri.label).toBe('Rent')
    }
  })

  it('parses BIP-72 r= payment requests with and without fallback address', () => {
    const withFallback = parsePaymentUri(
      `dash:${MAINNET_ADDR}?amount=0.25&r=https%3A%2F%2Fmerchant.example%2Fpay`,
      'mainnet',
    )
    expect(withFallback.kind).toBe('paymentRequest')
    if (withFallback.kind === 'paymentRequest') {
      expect(withFallback.host).toBe('merchant.example')
      expect(withFallback.fallback?.address).toBe(MAINNET_ADDR)
      expect(withFallback.fallback?.amountDuffs).toBe(25_000_000n)
    }

    const withoutFallback = parsePaymentUri(
      'dash:?r=https%3A%2F%2Fcheckout.dash.org%2Fpr%2F123',
      'mainnet',
    )
    expect(withoutFallback.kind).toBe('paymentRequest')
    if (withoutFallback.kind === 'paymentRequest') {
      expect(withoutFallback.host).toBe('checkout.dash.org')
      expect(withoutFallback.fallback).toBeNull()
    }
  })

  it('handles platform and shielded addresses including UTF-8 shielded memo', () => {
    const platform = parsePaymentUri(`dash:${TESTNET_PLATFORM_ADDR}?amount=0.01`, 'testnet')
    expect(platform.kind).toBe('accepted')
    if (platform.kind === 'accepted') {
      expect(platform.uri.addressClass).toBe('platform')
      expect(platform.uri.memo).toBeNull()
    }

    const shielded = parsePaymentUri(
      `dash:${TESTNET_SHIELDED.toUpperCase()}?amount=0.25&memo=caf%C3%A9%20a%2Bb`,
      'testnet',
    )
    expect(shielded.kind).toBe('accepted')
    if (shielded.kind === 'accepted') {
      expect(shielded.uri.address).toBe(TESTNET_SHIELDED)
      expect(shielded.uri.addressClass).toBe('shielded')
      expect(shielded.uri.memo).toBe('café a+b')
    }

    expect(classifyPaymentAddress(MAINNET_SHIELDED, 'mainnet')).toBe('shielded')
    expect(classifyPaymentAddress(MAINNET_SHIELDED, 'testnet')).toBe('invalid')
  })

  it('rejects negative, malformed, sub-duff, and over-supply amounts', () => {
    expect(parseDashAmountToDuffs('1.5')).toBe(150_000_000n)
    expect(parseDashAmountToDuffs('0.00000001')).toBe(1n)
    expect(parseDashAmountToDuffs('21000000')).toBe(2_100_000_000_000_000n)
    expect(parseDashAmountToDuffs('21000000.00000001')).toBeNull()
    expect(parseDashAmountToDuffs('-1')).toBeNull()
    expect(parseDashAmountToDuffs('0.000000001')).toBeNull()
    expect(parseDashAmountToDuffs('1abc')).toBeNull()

    expect(parsePaymentUri(`dash:${MAINNET_ADDR}?amount=-1`, 'mainnet').kind).toBe('rejected')
    expect(parsePaymentUri(`dash:${MAINNET_ADDR}?amount=21000001`, 'mainnet').kind).toBe('rejected')
  })

  it('strips bidi and control characters from display text', () => {
    expect(stripDisplayControls('Alice\u202e\u0007 Bob\u200b')).toBe('Alice Bob')
    const uri = `dash:${MAINNET_ADDR}?label=Shop%E2%80%AE&message=Hi%E2%80%8Bthere`
    const res = parsePaymentUri(uri, 'mainnet')
    expect(res.kind).toBe('accepted')
    if (res.kind === 'accepted') {
      expect(res.uri.label).toBe('Shop')
      expect(res.uri.message).toBe('Hithere')
    }
  })

  it('formats and redacts payment URIs and extracts deep links', () => {
    const formatted = formatPaymentUri({
      address: MAINNET_ADDR,
      amountDuffs: 150_000_000n,
      label: 'Rent May',
      message: 'Apt 4',
      user: 'alice',
    })
    expect(formatted).toBe(
      `dash:${MAINNET_ADDR}?amount=1.5&label=Rent%20May&message=Apt%204&user=alice`,
    )
    expect(redactPaymentUri(formatted)).toBe(
      `dash:${MAINNET_ADDR}?amount=[redacted]&label=[redacted]&message=[redacted]&user=[redacted]`,
    )
    expect(extractDeepLinkUri(['electron.exe', 'dash:Xabc?amount=1'])).toBe('dash:Xabc?amount=1')
    expect(extractDeepLinkUri(['electron.exe', '--flag'])).toBeNull()
  })
})
