import { afterEach, describe, expect, it, vi } from 'vitest'
import { countryName, normalizeCountryCode } from '@renderer/utils/countryFlag'

describe('normalizeCountryCode', () => {
  it('normalizes valid two-letter codes to uppercase', () => {
    expect(normalizeCountryCode('de')).toBe('DE')
    expect(normalizeCountryCode(' us ')).toBe('US')
    expect(normalizeCountryCode('GB')).toBe('GB')
  })

  it('returns null for missing or invalid codes', () => {
    expect(normalizeCountryCode(null)).toBeNull()
    expect(normalizeCountryCode(undefined)).toBeNull()
    expect(normalizeCountryCode('')).toBeNull()
    expect(normalizeCountryCode('   ')).toBeNull()
    expect(normalizeCountryCode('U')).toBeNull()
    expect(normalizeCountryCode('USA')).toBeNull()
    expect(normalizeCountryCode('1A')).toBeNull()
    expect(normalizeCountryCode('--')).toBeNull()
  })
})

describe('countryName', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the English region name for valid ISO codes', () => {
    expect(countryName('US')).toBe('United States')
    expect(countryName('de')).toBe('Germany')
    expect(countryName(' jp ')).toBe('Japan')
  })

  it('returns an empty string for invalid or missing codes', () => {
    expect(countryName(null)).toBe('')
    expect(countryName(undefined)).toBe('')
    expect(countryName('')).toBe('')
    expect(countryName('invalid')).toBe('')
  })

  it('falls back to uppercase ISO code when DisplayNames throws', () => {
    vi.spyOn(Intl.DisplayNames.prototype, 'of').mockImplementation(() => {
      throw new Error('DisplayNames failed')
    })

    expect(countryName('fr')).toBe('FR')
  })
})
