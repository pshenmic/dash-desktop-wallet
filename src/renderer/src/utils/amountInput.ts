import { ALLOCATION_EMPTY_VALUE } from '../constants/allocationAmountRow'
import {
  ALLOCATION_DASH_COMPACT_DECIMALS,
  AMOUNT_ZERO_VALUE,
  BTC_CURRENCY_FRACTION_DIGITS,
  DECIMAL_NUMBER_PATTERN,
} from '../constants/amountInput'
import { DASH_UNIT, DUFFS_PER_DASH, FIAT_APPROX_PREFIX } from '../constants/balance'
import { AmountInputMode } from '../enums/AmountInputMode'
import type { FiatFieldParts } from '../types/AllocationAmountRow'
import type { FiatHintFormatter } from '../types/AmountInput'
import { formatApproxFiat } from './approxFiat'
import { creditsToDash, creditsToDuffs, davToDash, davToDashCompact } from './balance'
import {
  convertDuffsToFiat,
  currencySymbol,
  fiatFractionDigits,
  formatDuffsAsFiat,
  formatFiatAmount,
} from './fiat'

export function normalizeDecimalInput(raw: string): string {
  return raw.replaceAll(',', '.')
}

export function isValidAmountInput(value: string, maxDecimals: number): boolean {
  if (value === '') return true
  const decimals = Math.max(0, Math.floor(maxDecimals))
  return new RegExp(`^\\d*(?:\\.\\d{0,${decimals}})?$`).test(value)
}

function positiveNumberToFraction(value: number): { numerator: bigint; denominator: bigint } {
  const [coeff, expStr = '0'] = value.toExponential().split('e')
  const [whole, frac = ''] = coeff.split('.')
  const mantissa = BigInt(`${whole}${frac}`)
  const exp = Number(expStr) - frac.length
  if (exp >= 0) {
    return { numerator: mantissa * 10n ** BigInt(exp), denominator: 1n }
  }
  return { numerator: mantissa, denominator: 10n ** BigInt(-exp) }
}

export function fiatInputToDuffs(fiatText: string, rate: number): bigint {
  if (!Number.isFinite(rate) || rate <= 0) return 0n
  const normalized = normalizeDecimalInput(fiatText.trim())
  if (normalized === '' || normalized === '.' || !DECIMAL_NUMBER_PATTERN.test(normalized)) {
    return 0n
  }

  const [wholePart = '', fracPart = ''] = normalized.split('.')
  const digits = `${wholePart}${fracPart}`
  if (digits === '') return 0n

  const fiatScaled = BigInt(digits)
  if (fiatScaled <= 0n) return 0n

  const fiatScale = 10n ** BigInt(fracPart.length)
  const rateFraction = positiveNumberToFraction(rate)
  const numerator = fiatScaled * DUFFS_PER_DASH * rateFraction.denominator
  const denominator = fiatScale * rateFraction.numerator
  return (numerator + denominator / 2n) / denominator
}

export function formatDuffsForFiatInput(duffs: bigint, rate: number, currency: string): string {
  if (duffs <= 0n || !Number.isFinite(rate) || rate <= 0) return AMOUNT_ZERO_VALUE
  const fiat = convertDuffsToFiat(duffs, rate)
  if (!Number.isFinite(fiat) || fiat <= 0) return AMOUNT_ZERO_VALUE

  const digits = fiatFractionDigits(currency)
  const fixed = fiat.toFixed(digits)
  if (digits === BTC_CURRENCY_FRACTION_DIGITS && fixed.includes('.')) {
    const trimmed = fixed.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1')
    return trimmed === '' ? AMOUNT_ZERO_VALUE : trimmed
  }
  return fixed
}

export function formatFiatLimitHint(duffs: bigint, rate: number, currency: string): string {
  const formatted = formatDuffsAsFiat(duffs, rate, currency)
  if (duffs > 0n && Number.isFinite(rate) && rate > 0) {
    const fiat = convertDuffsToFiat(duffs, rate)
    if (Number.isFinite(fiat) && formatFiatAmount(fiat, currency) === formatFiatAmount(0, currency)) {
      const digits = fiatFractionDigits(currency)
      const symbol = currencySymbol(currency)
      const minUnit = digits > 0 ? `0.${'0'.repeat(digits - 1)}1` : '1'
      return `< ${symbol}${minUnit}`
    }
  }
  return formatApproxFiat(formatted)
}

export function formatDashAmountWithFiat(
  duffs: bigint,
  fiatHint?: FiatHintFormatter | null,
): string {
  const base = `${davToDash(duffs)} ${DASH_UNIT}`
  return fiatHint ? `${base} (${fiatHint(duffs)})` : base
}

export function formatCreditsDashWithFiat(
  credits: bigint,
  fiatHint?: FiatHintFormatter | null,
): string {
  const base = `${creditsToDash(credits)} ${DASH_UNIT}`
  return fiatHint ? `${base} (${fiatHint(creditsToDuffs(credits))})` : base
}

export function formatSecondaryEquivalent(
  duffs: bigint,
  mode: AmountInputMode,
  formatFiat: (duffs: bigint) => string,
): string {
  if (mode === AmountInputMode.Fiat) {
    return `${FIAT_APPROX_PREFIX}${davToDash(duffs)} ${DASH_UNIT}`
  }
  return formatApproxFiat(formatFiat(duffs))
}

export function allocationDashFieldParts(duffs: bigint): FiatFieldParts {
  return {
    value: duffs > 0n ? formatApproxFiat(davToDashCompact(duffs, ALLOCATION_DASH_COMPACT_DECIMALS)) : ALLOCATION_EMPTY_VALUE,
    symbol: DASH_UNIT,
  }
}
