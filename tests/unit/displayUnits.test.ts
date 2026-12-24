import { describe, expect, it } from 'vitest'
import { THIN_SPACE } from '../../src/renderer/src/constants/displayUnits'
import {
  displayUnitLabel,
  formatAmountInUnit,
  isDisplayUnit,
  parseAmountInUnit,
} from '../../src/renderer/src/utils/displayUnits'

describe('displayUnits', () => {
  it('validates supported unit codes', () => {
    expect(isDisplayUnit('DASH')).toBe(true)
    expect(isDisplayUnit('mDASH')).toBe(true)
    expect(isDisplayUnit('uDASH')).toBe(true)
    expect(isDisplayUnit('duffs')).toBe(true)
    expect(isDisplayUnit('sat')).toBe(false)
  })

  it('returns mainnet and testnet labels matching dash-qt conventions', () => {
    expect(displayUnitLabel('DASH', 'mainnet')).toBe('DASH')
    expect(displayUnitLabel('DASH', 'testnet')).toBe('tDASH')
    expect(displayUnitLabel('mDASH', 'mainnet')).toBe('mDASH')
    expect(displayUnitLabel('mDASH', 'testnet')).toBe('mtDASH')
    expect(displayUnitLabel('uDASH', 'mainnet')).toBe('\u03bcDASH')
    expect(displayUnitLabel('uDASH', 'testnet')).toBe('\u03bctDASH')
    expect(displayUnitLabel('duffs', 'mainnet')).toBe('duffs')
    expect(displayUnitLabel('duffs', 'testnet')).toBe('tduffs')
  })

  it('formats exact bigint amounts across all 4 units with zero precision loss', () => {
    const sample = 123_456_789n
    expect(formatAmountInUnit(sample, 'DASH', 'mainnet')).toBe('1.23456789 DASH')
    expect(formatAmountInUnit(sample, 'mDASH', 'mainnet')).toBe('1234.56789 mDASH')
    expect(formatAmountInUnit(sample, 'uDASH', 'mainnet')).toBe(`1${THIN_SPACE}234${THIN_SPACE}567.89 \u03bcDASH`)
    expect(formatAmountInUnit(sample, 'duffs', 'mainnet')).toBe(`123${THIN_SPACE}456${THIN_SPACE}789 duffs`)

    expect(formatAmountInUnit(sample, 'DASH', 'testnet')).toBe('1.23456789 tDASH')
    expect(formatAmountInUnit(sample, 'mDASH', 'testnet', { alwaysSeparate: true })).toBe(`1${THIN_SPACE}234.56789 mtDASH`)
    expect(formatAmountInUnit(100_000_000n, 'DASH', 'mainnet', { trimTrailingZeros: true, signed: true })).toBe('+1 DASH')
    expect(formatAmountInUnit(-50_000_000n, 'DASH', 'mainnet', { trimTrailingZeros: true })).toBe('-0.5 DASH')
  })

  it('round-trips parsed amounts across all 4 units', () => {
    expect(parseAmountInUnit('1.23456789', 'DASH')).toBe(123_456_789n)
    expect(parseAmountInUnit('1 234.56789', 'mDASH')).toBe(123_456_789n)
    expect(parseAmountInUnit(`1${THIN_SPACE}234${THIN_SPACE}567.89`, 'uDASH')).toBe(123_456_789n)
    expect(parseAmountInUnit('123456789', 'duffs')).toBe(123_456_789n)
    expect(parseAmountInUnit('-0.001', 'DASH')).toBe(-100_000n)
    expect(parseAmountInUnit('1.123', 'uDASH')).toBeNull()
    expect(parseAmountInUnit('abc', 'DASH')).toBeNull()
    expect(parseAmountInUnit('', 'DASH')).toBeNull()
  })
})
