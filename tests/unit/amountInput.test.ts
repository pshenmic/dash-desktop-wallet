import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AmountInputMode } from '../../src/renderer/src/enums/AmountInputMode'
import {
  allocationDashFieldParts,
  fiatInputToDuffs,
  formatCreditsDashWithFiat,
  formatDashAmountWithFiat,
  formatDuffsForFiatInput,
  formatFiatLimitHint,
  formatSecondaryEquivalent,
  isValidAmountInput,
  normalizeDecimalInput,
} from '../../src/renderer/src/utils/amountInput'
import { formatDuffsAsFiat } from '../../src/renderer/src/utils/fiat'
import type { UseFiatAmountInputResult } from '../../src/renderer/src/types/AmountInput'

const ONE_DASH = 100_000_000n

const hookHarness = vi.hoisted(() => ({
  currency: 'usd',
  rateReady: true,
  rate: 30,
  storage: new Map<string, string>(),
  index: 0,
  states: [] as unknown[],
  callbacks: [] as Array<{ deps: unknown[]; value: unknown }>,
  memos: [] as Array<{ deps: unknown[]; value: unknown }>,
  storeCleanups: new Map<number, () => void>(),
}))

vi.mock('react', () => ({
  useState: <T>(initial: T | (() => T)) => {
    const index = hookHarness.index++
    if (!(index in hookHarness.states)) {
      hookHarness.states[index] = typeof initial === 'function' ? (initial as () => T)() : initial
    }
    return [
      hookHarness.states[index],
      (update: T | ((prev: T) => T)) => {
        hookHarness.states[index] = typeof update === 'function'
          ? (update as (prev: T) => T)(hookHarness.states[index] as T)
          : update
      },
    ]
  },
  useCallback: <T>(callback: T, deps: unknown[]): T => {
    const index = hookHarness.index++
    const previous = hookHarness.callbacks[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      hookHarness.callbacks[index] = { deps, value: callback }
    }
    return hookHarness.callbacks[index].value as T
  },
  useMemo: <T>(factory: () => T, deps: unknown[]): T => {
    const index = hookHarness.index++
    const previous = hookHarness.memos[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      hookHarness.memos[index] = { deps, value: factory() }
    }
    return hookHarness.memos[index].value as T
  },
  useSyncExternalStore: <T>(subscribe: (listener: () => void) => () => void, getSnapshot: () => T): T => {
    const index = hookHarness.index++
    if (!hookHarness.storeCleanups.has(index)) {
      hookHarness.storeCleanups.set(index, subscribe(() => {}))
    }
    return getSnapshot()
  },
}))

vi.mock('@renderer/hooks/useFiat', () => ({
  useFiat: () => ({
    currency: hookHarness.currency,
    rateReady: hookHarness.rateReady,
    setCurrency: vi.fn(),
    format: (duffs: bigint) => formatDuffsAsFiat(duffs, hookHarness.rate, hookHarness.currency),
  }),
}))

vi.mock('@renderer/hooks/useRates', () => ({
  useRates: () => ({
    rates: hookHarness.rateReady ? { [hookHarness.currency]: hookHarness.rate } : {},
    changes24h: {},
    updatedAt: null,
    stale: false,
  }),
}))

import { setAmountInputMode, useAmountInputMode } from '../../src/renderer/src/hooks/useAmountInputMode'
import { useFiatAmountInput } from '../../src/renderer/src/hooks/useFiatAmountInput'

function resetHookState(): void {
  hookHarness.index = 0
  hookHarness.states = []
  hookHarness.callbacks = []
  hookHarness.memos = []
  for (const cleanup of hookHarness.storeCleanups.values()) cleanup()
  hookHarness.storeCleanups.clear()
}

function renderFiatHook(
  dashValue: string,
  onDashChange: (next: string) => void,
  overrides: { forceDash?: boolean; disabled?: boolean; maxDuffsCap?: bigint | null } = {},
): UseFiatAmountInputResult {
  hookHarness.index = 0
  return useFiatAmountInput({
    dashValue,
    onDashChange,
    ...overrides,
  })
}

describe('normalizeDecimalInput', () => {
  it('replaces commas with dots', () => {
    expect(normalizeDecimalInput('12,34')).toBe('12.34')
    expect(normalizeDecimalInput('1,2,3')).toBe('1.2.3')
    expect(normalizeDecimalInput('12.34')).toBe('12.34')
    expect(normalizeDecimalInput('')).toBe('')
  })
})

describe('isValidAmountInput', () => {
  it('accepts empty, leading dot, and valid decimal precision', () => {
    expect(isValidAmountInput('', 8)).toBe(true)
    expect(isValidAmountInput('.', 8)).toBe(true)
    expect(isValidAmountInput('0.', 8)).toBe(true)
    expect(isValidAmountInput('.5', 2)).toBe(true)
    expect(isValidAmountInput('123.45678901', 8)).toBe(true)
    expect(isValidAmountInput('12.34', 2)).toBe(true)
  })

  it('rejects excess decimals and non-numeric input', () => {
    expect(isValidAmountInput('12.345', 2)).toBe(false)
    expect(isValidAmountInput('1.123456789', 8)).toBe(false)
    expect(isValidAmountInput('-5', 2)).toBe(false)
    expect(isValidAmountInput('1.2.3', 2)).toBe(false)
    expect(isValidAmountInput('10abc', 2)).toBe(false)
  })
})

describe('fiatInputToDuffs', () => {
  it('converts fiat text to rounded duffs at the given rate', () => {
    expect(fiatInputToDuffs('30', 30)).toBe(ONE_DASH)
    expect(fiatInputToDuffs('15.50', 31)).toBe(50_000_000n)
    expect(fiatInputToDuffs('0.01', 30)).toBe(33_333n)
    expect(fiatInputToDuffs('10,50', 30)).toBe(35_000_000n)
  })

  it('handles IEEE-754 tricky ratios without floating-point drift', () => {
    expect(fiatInputToDuffs('0.3', 0.1)).toBe(300_000_000n)
  })

  it('handles empty, dot, non-positive, and invalid rates safely', () => {
    expect(fiatInputToDuffs('', 30)).toBe(0n)
    expect(fiatInputToDuffs('.', 30)).toBe(0n)
    expect(fiatInputToDuffs('0', 30)).toBe(0n)
    expect(fiatInputToDuffs('0.00', 30)).toBe(0n)
    expect(fiatInputToDuffs('abc', 30)).toBe(0n)
    expect(fiatInputToDuffs('30', 0)).toBe(0n)
    expect(fiatInputToDuffs('30', -10)).toBe(0n)
    expect(fiatInputToDuffs('30', Number.NaN)).toBe(0n)
    expect(fiatInputToDuffs('30', Number.POSITIVE_INFINITY)).toBe(0n)
  })

  it('handles large numbers safely without precision loss or overflow errors', () => {
    expect(fiatInputToDuffs('1000000000001', 50)).toBe(2_000_000_000_002_000_000n)
    expect(fiatInputToDuffs('9'.repeat(120), 30)).toBeGreaterThan(0n)
  })
})

describe('formatDuffsForFiatInput', () => {
  it('formats 2 fixed decimals without grouping or symbols for standard currencies', () => {
    expect(formatDuffsForFiatInput(ONE_DASH * 50n, 24.69, 'usd')).toBe('1234.50')
    expect(formatDuffsForFiatInput(ONE_DASH, 30, 'eur')).toBe('30.00')
    expect(formatDuffsForFiatInput(ONE_DASH, 3000, 'rub')).toBe('3000.00')
  })

  it('trims trailing zeros up to 8 decimals for btc', () => {
    expect(formatDuffsForFiatInput(ONE_DASH, 0.0005, 'btc')).toBe('0.0005')
    expect(formatDuffsForFiatInput(ONE_DASH * 2000n, 0.0005, 'btc')).toBe('1')
    expect(formatDuffsForFiatInput(ONE_DASH, 0.12345678, 'btc')).toBe('0.12345678')
    expect(formatDuffsForFiatInput(1n, 0.00001, 'btc')).toBe('0')
  })

  it('returns 0 when duffs <= 0 or rate is invalid', () => {
    expect(formatDuffsForFiatInput(0n, 30, 'usd')).toBe('0')
    expect(formatDuffsForFiatInput(-100n, 30, 'usd')).toBe('0')
    expect(formatDuffsForFiatInput(ONE_DASH, 0, 'usd')).toBe('0')
  })
})

describe('formatFiatLimitHint', () => {
  it('returns sub-cent hint when positive duffs round to zero', () => {
    expect(formatFiatLimitHint(1_000n, 30, 'usd')).toBe('< $0.01')
    expect(formatFiatLimitHint(1_000n, 30, 'eur')).toBe('< €0.01')
    expect(formatFiatLimitHint(1_000n, 30, 'rub')).toBe('< ₽0.01')
    expect(formatFiatLimitHint(1n, 0.0003, 'btc')).toBe('< ₿0.00000001')
  })

  it('returns approximate fiat otherwise', () => {
    expect(formatFiatLimitHint(0n, 30, 'usd')).toBe('~ $0.00')
    expect(formatFiatLimitHint(ONE_DASH, 30, 'usd')).toBe('~ $30.00')
    expect(formatFiatLimitHint(ONE_DASH * 50n, 24.69, 'usd')).toBe('~ $1,234.50')
  })
})

describe('formatDashAmountWithFiat & formatCreditsDashWithFiat', () => {
  const hint = (duffs: bigint): string => formatFiatLimitHint(duffs, 30, 'usd')

  it('formats Dash amount with optional fiat hint', () => {
    expect(formatDashAmountWithFiat(ONE_DASH, null)).toBe('1 Dash')
    expect(formatDashAmountWithFiat(ONE_DASH, hint)).toBe('1 Dash (~ $30.00)')
    expect(formatDashAmountWithFiat(1_000n, hint)).toBe('0.00001 Dash (< $0.01)')
  })

  it('formats credits in Dash with optional fiat hint', () => {
    const oneDashCredits = 100_000_000_000n
    expect(formatCreditsDashWithFiat(oneDashCredits)).toBe('1 Dash')
    expect(formatCreditsDashWithFiat(oneDashCredits, hint)).toBe('1 Dash (~ $30.00)')
    expect(formatCreditsDashWithFiat(500_000n, hint)).toBe('0.000005 Dash (< $0.01)')
  })
})

describe('formatSecondaryEquivalent', () => {
  const formatUsd = (duffs: bigint): string => formatDuffsAsFiat(duffs, 30, 'usd')

  it('shows approximate Dash in Fiat mode and approximate fiat in Dash mode', () => {
    expect(formatSecondaryEquivalent(ONE_DASH, AmountInputMode.Fiat, formatUsd)).toBe('~ 1 Dash')
    expect(formatSecondaryEquivalent(0n, AmountInputMode.Fiat, formatUsd)).toBe('~ 0 Dash')
    expect(formatSecondaryEquivalent(ONE_DASH, AmountInputMode.Dash, formatUsd)).toBe('~ $30.00')
    expect(formatSecondaryEquivalent(0n, AmountInputMode.Dash, formatUsd)).toBe('~ $0.00')
  })
})

describe('allocationDashFieldParts', () => {
  it('returns 0 for empty/zero duffs and compact approximate Dash otherwise', () => {
    expect(allocationDashFieldParts(0n)).toEqual({ value: '0', symbol: 'Dash' })
    expect(allocationDashFieldParts(150_000_000n)).toEqual({ value: '~ 1.5', symbol: 'Dash' })
    expect(allocationDashFieldParts(1n)).toEqual({ value: '~ <0.0001', symbol: 'Dash' })
  })
})

describe('useAmountInputMode & useFiatAmountInput', () => {
  beforeEach(() => {
    resetHookState()
    hookHarness.currency = 'usd'
    hookHarness.rateReady = true
    hookHarness.rate = 30
    hookHarness.storage.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => hookHarness.storage.get(key) ?? null,
      setItem: (key: string, value: string) => { hookHarness.storage.set(key, value) },
    })
    setAmountInputMode(AmountInputMode.Fiat)
  })

  afterEach(() => {
    resetHookState()
    vi.unstubAllGlobals()
  })

  it('resolves Fiat by default when rates are ready, and falls back to Dash when forced or unavailable', () => {
    hookHarness.index = 0
    expect(useAmountInputMode(false)).toMatchObject({
      mode: AmountInputMode.Fiat,
      isFiat: true,
      canToggle: true,
    })

    hookHarness.index = 0
    expect(useAmountInputMode(true)).toMatchObject({
      mode: AmountInputMode.Dash,
      isFiat: false,
      canToggle: false,
    })

    hookHarness.rateReady = false
    hookHarness.index = 0
    expect(useAmountInputMode(false)).toMatchObject({
      mode: AmountInputMode.Dash,
      isFiat: false,
      canToggle: false,
    })
  })

  it('keeps fiat draft stable while typing "0." or "10.50" and across 60s rate refreshes', () => {
    let dashValue = ''
    const onDashChange = vi.fn((next: string) => { dashValue = next })

    let state = renderFiatHook(dashValue, onDashChange)
    expect(state.placeholder).toBe('0.00')
    expect(state.emptySecondaryText).toBe('~ 0 Dash')
    expect(state.secondaryText).toBeNull()

    state.onInputChange('0.')
    expect(dashValue).toBe('')
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.displayValue).toBe('0.')
    expect(state.hasTypedValue).toBe(true)

    state.onInputChange('10,50')
    expect(dashValue).toBe('0.35')
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.displayValue).toBe('10.50')
    expect(state.amountDuffs).toBe(35_000_000n)
    expect(state.secondaryText).toBe('~ 0.35 Dash')

    // Simulated 60s background rate refresh does not mutate dashValue or fiatDraft.text
    hookHarness.rate = 35
    state = renderFiatHook(dashValue, onDashChange)
    expect(dashValue).toBe('0.35')
    expect(state.displayValue).toBe('10.50')
  })

  it('preserves exact duffs on mode toggle and updates display when external dashValue changes', () => {
    let dashValue = '1.23456789'
    const onDashChange = vi.fn((next: string) => { dashValue = next })

    let state = renderFiatHook(dashValue, onDashChange)
    expect(state.displayValue).toBe('37.04')
    expect(state.amountDuffs).toBe(123_456_789n)

    state.onToggleMode()
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.mode).toBe(AmountInputMode.Dash)
    expect(state.displayValue).toBe('1.23456789')
    expect(state.amountDuffs).toBe(123_456_789n)
    expect(state.emptySecondaryText).toBe('~ $0.00')
    expect(state.secondaryText).toBe('~ $37.04')
    expect(state.fiatHint).toBeNull()

    state.onToggleMode()
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.mode).toBe(AmountInputMode.Fiat)
    expect(state.displayValue).toBe('37.04')
    expect(state.amountDuffs).toBe(123_456_789n)
    expect(state.fiatHint?.(1_000n)).toBe('< $0.01')

    // External Max update overrides any draft
    state.onInputChange('15')
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.displayValue).toBe('15')

    dashValue = '2'
    state = renderFiatHook(dashValue, onDashChange)
    expect(state.displayValue).toBe('60.00')
  })

  it('clamps typed input to maxDuffsCap in both Fiat and Dash modes', () => {
    let dashValue = ''
    const onDashChange = vi.fn((next: string) => { dashValue = next })
    const cap = 50_000_000n // 0.5 Dash ($15.00 at $30/Dash)

    let state = renderFiatHook(dashValue, onDashChange, { maxDuffsCap: cap })
    state.onInputChange('20')
    expect(dashValue).toBe('0.5')
    state = renderFiatHook(dashValue, onDashChange, { maxDuffsCap: cap })
    expect(state.displayValue).toBe('15.00')

    state.onToggleMode()
    state = renderFiatHook(dashValue, onDashChange, { maxDuffsCap: cap })
    state.onInputChange('1.5')
    expect(dashValue).toBe('0.5')
  })
})
