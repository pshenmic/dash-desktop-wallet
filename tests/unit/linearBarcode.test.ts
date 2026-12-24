import { describe, expect, it } from 'vitest'
import {
  code128SymbolsFor,
  computeEan13CheckDigit,
  computeUpcACheckDigit,
  encodeCode128,
  encodeEan13,
  encodeLinearBarcode,
  encodeUpcA,
  modulesToSvgBars,
} from '../../src/renderer/src/utils/linearBarcode'

describe('linearBarcode', () => {
  it('encodes Code 128 with valid start, check symbol, and stop', () => {
    const numeric = code128SymbolsFor('600649123456')!
    expect(numeric[0]).toBe(105) // START C
    expect(numeric[numeric.length - 1]).toBe(106) // STOP
    expect(numeric.slice(1, -2)).toEqual([60, 6, 49, 12, 34, 56])

    const expectedCheck =
      numeric.slice(0, -2).reduce((sum, sym, idx) => sum + sym * Math.max(idx, 1), 0) % 103
    expect(numeric[numeric.length - 2]).toBe(expectedCheck)

    const alpha = code128SymbolsFor('DASH-2026')!
    expect(alpha[0]).toBe(104) // START B
    expect(encodeCode128('DASH-2026')!.length).toBeGreaterThan(50)
    expect(encodeCode128('')).toBeNull()
    expect(encodeCode128('bad\nvalue')).toBeNull()
  })

  it('computes EAN-13 check digits and rejects tampered codes', () => {
    expect(computeEan13CheckDigit('400638133393')).toBe(1)
    expect(computeEan13CheckDigit('590123412345')).toBe(7)
    expect(computeEan13CheckDigit('123')).toBeNull()

    const with12 = encodeEan13('400638133393')!
    const with13 = encodeEan13('4006381333931')!
    expect(with12).toEqual(with13)
    expect(with13).toHaveLength(95)

    // Invalid check digit
    expect(encodeEan13('4006381333932')).toBeNull()
    // Non-digits
    expect(encodeEan13('40063813339A')).toBeNull()
  })

  it('computes UPC-A check digits and matches EAN-13 zero-prefix encoding', () => {
    expect(computeUpcACheckDigit('03600029145')).toBe(2)
    expect(computeUpcACheckDigit('01234567890')).toBe(5)

    const upca = encodeUpcA('036000291452')!
    const ean13 = encodeEan13('0036000291452')!
    expect(upca).toEqual(ean13)
    expect(encodeUpcA('036000291453')).toBeNull()
  })

  it('converts module arrays to merged SVG bar rects with quiet zones', () => {
    const { bars, totalWidth } = modulesToSvgBars([true, true, false, true, false, false, true], 4)
    expect(totalWidth).toBe(15)
    expect(bars).toEqual([
      { x: 4, width: 2 },
      { x: 7, width: 1 },
      { x: 10, width: 1 },
    ])

    const encoded = encodeLinearBarcode('code128', '600649123456')!
    expect(encoded.format).toBe('code128')
    expect(encoded.quietZone).toBe(10)
    expect(encoded.bars.length).toBeGreaterThan(10)
    expect(encoded.totalWidth).toBe(encoded.modules.length + 20)
  })
})
