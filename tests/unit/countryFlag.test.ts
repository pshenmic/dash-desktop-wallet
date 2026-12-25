import { afterEach, describe, expect, it, vi } from 'vitest'
import { API } from '@renderer/api'
import { GEO_INFO_DEBOUNCE_MS, GEO_INFO_NULL_RETRY_MS } from '@renderer/constants/countryFlag'
import { countryName, normalizeCountryCode } from '@renderer/utils/countryFlag'

const hookHarness = vi.hoisted(() => ({
  stateValue: 0,
  effects: [] as Array<() => void | (() => void)>,
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: number) => [
    hookHarness.stateValue ?? initial,
    (updater: number | ((prev: number) => number)) => {
      hookHarness.stateValue = typeof updater === 'function' ? updater(hookHarness.stateValue) : updater
    },
  ],
  useMemo: <T,>(factory: () => T) => factory(),
  useEffect: (fn: () => void | (() => void)) => {
    hookHarness.effects.push(fn)
  },
}))

import { clearGeoInfoCache, useGeoInfo } from '@renderer/hooks/useGeoInfo'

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

describe('useGeoInfo null retry', () => {
  afterEach(() => {
    clearGeoInfoCache()
    hookHarness.stateValue = 0
    hookHarness.effects = []
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('retries addresses initially resolved as null after GEO_INFO_NULL_RETRY_MS and caches resolved codes', async () => {
    vi.useFakeTimers()
    const cleanups: Array<() => void> = []

    const getGeoInfoSpy = vi.spyOn(API, 'getGeoInfo')
      .mockResolvedValueOnce({ '198.51.100.42': null })
      .mockResolvedValueOnce({ '198.51.100.42': 'DE' })

    const runRender = () => {
      while (cleanups.length > 0) cleanups.pop()!()
      hookHarness.effects = []
      const output = useGeoInfo(['198.51.100.42'])
      for (const effect of hookHarness.effects) {
        const cleanup = effect()
        if (typeof cleanup === 'function') cleanups.push(cleanup)
      }
      return output
    }

    expect(runRender()).toEqual({ '198.51.100.42': null })
    await vi.advanceTimersByTimeAsync(GEO_INFO_DEBOUNCE_MS)
    expect(getGeoInfoSpy).toHaveBeenCalledTimes(1)
    expect(runRender()).toEqual({ '198.51.100.42': null })

    await vi.advanceTimersByTimeAsync(GEO_INFO_NULL_RETRY_MS)
    runRender()
    await vi.advanceTimersByTimeAsync(GEO_INFO_DEBOUNCE_MS)
    expect(getGeoInfoSpy).toHaveBeenCalledTimes(2)
    expect(runRender()).toEqual({ '198.51.100.42': 'DE' })

    await vi.advanceTimersByTimeAsync(GEO_INFO_NULL_RETRY_MS * 3)
    runRender()
    await vi.advanceTimersByTimeAsync(GEO_INFO_DEBOUNCE_MS)
    expect(getGeoInfoSpy).toHaveBeenCalledTimes(2)

    while (cleanups.length > 0) cleanups.pop()!()
  })
})
