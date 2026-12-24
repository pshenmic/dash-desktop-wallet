import { useCallback, useMemo, useState } from 'react'
import {
  AMOUNT_ZERO_VALUE,
  DASH_INPUT_MAX_DECIMALS,
  FIAT_TWO_DECIMAL_PLACEHOLDER,
} from '@renderer/constants/amountInput'
import { AmountInputMode } from '@renderer/enums/AmountInputMode'
import type {
  FiatHintFormatter,
  FiatInputDraft,
  UseFiatAmountInputParams,
  UseFiatAmountInputResult,
} from '@renderer/types/AmountInput'
import {
  fiatInputToDuffs,
  formatDuffsForFiatInput,
  formatFiatLimitHint,
  formatSecondaryEquivalent,
  isValidAmountInput,
  normalizeDecimalInput,
} from '@renderer/utils/amountInput'
import { dashToDuffs, davToDash } from '@renderer/utils/balance'
import { currencySymbol as resolveCurrencySymbol, fiatFractionDigits } from '@renderer/utils/fiat'
import { useAmountInputMode } from './useAmountInputMode'
import { useFiat } from './useFiat'
import { useRates } from './useRates'

export function useFiatAmountInput({
  dashValue,
  onDashChange,
  forceDash = false,
  disabled = false,
  maxDuffsCap = null,
}: UseFiatAmountInputParams): UseFiatAmountInputResult {
  const { currency, rateReady, format } = useFiat()
  const ratesResult = useRates()
  const { mode, isFiat, canToggle, setMode } = useAmountInputMode(forceDash)
  const [fiatDraft, setFiatDraft] = useState<FiatInputDraft | null>(null)

  const rate = ratesResult.rates[currency] ?? 0
  const currencyCode = currency.toUpperCase()
  const symbol = resolveCurrencySymbol(currency) || currencyCode
  const amountDuffs = dashToDuffs(dashValue)

  const draftMatches =
    fiatDraft !== null && fiatDraft.syncedDash === dashValue && fiatDraft.currency === currency

  let displayValue: string
  if (isFiat) {
    if (draftMatches) {
      displayValue = fiatDraft.text
    } else if (dashValue === '') {
      displayValue = ''
    } else {
      displayValue = formatDuffsForFiatInput(amountDuffs, rate, currency)
    }
  } else {
    displayValue = dashValue
  }

  const hasTypedValue = displayValue !== ''
  const placeholder = isFiat
    ? (fiatFractionDigits(currency) === 2 ? FIAT_TWO_DECIMAL_PLACEHOLDER : AMOUNT_ZERO_VALUE)
    : AMOUNT_ZERO_VALUE

  const emptySecondaryText = useMemo(
    () => formatSecondaryEquivalent(0n, mode, format),
    [mode, format],
  )

  const secondaryText = amountDuffs > 0n
    ? formatSecondaryEquivalent(amountDuffs, mode, format)
    : null

  const fiatHint = useMemo<FiatHintFormatter | null>(
    () => (isFiat && rateReady ? (duffs: bigint) => formatFiatLimitHint(duffs, rate, currency) : null),
    [isFiat, rateReady, rate, currency],
  )

  const onInputChange = useCallback((raw: string) => {
    if (disabled) return
    const normalized = normalizeDecimalInput(raw)

    if (isFiat) {
      if (!isValidAmountInput(normalized, fiatFractionDigits(currency))) return
      if (normalized === '') {
        setFiatDraft(null)
        onDashChange('')
        return
      }

      const nextDuffs = fiatInputToDuffs(normalized, rate)
      if (maxDuffsCap != null && maxDuffsCap >= 0n && nextDuffs > maxDuffsCap) {
        const clampedDash = maxDuffsCap > 0n ? davToDash(maxDuffsCap) : AMOUNT_ZERO_VALUE
        const clampedFiat = formatDuffsForFiatInput(maxDuffsCap, rate, currency)
        setFiatDraft({ text: clampedFiat, syncedDash: clampedDash, currency })
        onDashChange(clampedDash)
        return
      }

      const nextDash = nextDuffs > 0n ? davToDash(nextDuffs) : ''
      setFiatDraft({ text: normalized, syncedDash: nextDash, currency })
      onDashChange(nextDash)
      return
    }

    if (!isValidAmountInput(normalized, DASH_INPUT_MAX_DECIMALS)) return
    setFiatDraft(null)

    if (normalized !== '' && maxDuffsCap != null && maxDuffsCap >= 0n) {
      const nextDuffs = dashToDuffs(normalized)
      if (nextDuffs > maxDuffsCap) {
        onDashChange(maxDuffsCap > 0n ? davToDash(maxDuffsCap) : AMOUNT_ZERO_VALUE)
        return
      }
    }

    onDashChange(normalized)
  }, [disabled, isFiat, currency, rate, maxDuffsCap, onDashChange])

  const onToggleMode = useCallback(() => {
    if (!canToggle || disabled) return
    setFiatDraft(null)
    setMode(isFiat ? AmountInputMode.Dash : AmountInputMode.Fiat)
  }, [canToggle, disabled, isFiat, setMode])

  const resetDraft = useCallback(() => {
    setFiatDraft(null)
  }, [])

  return {
    mode,
    isFiat,
    canToggle,
    currency,
    currencyCode,
    currencySymbol: symbol,
    displayValue,
    hasTypedValue,
    placeholder,
    amountDuffs,
    secondaryText,
    emptySecondaryText,
    fiatHint,
    onInputChange,
    onToggleMode,
    resetDraft,
  }
}
