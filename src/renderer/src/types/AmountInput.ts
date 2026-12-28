import type { AmountInputMode } from '../enums/AmountInputMode'

export type AmountUnitSwitchSize = 'md' | 'sm' | 'xs'

export interface FiatInputDraft {
  text: string
  syncedDash: string
  currency: string
}

export type FiatHintFormatter = (duffs: bigint) => string

export interface UseAmountInputModeResult {
  preferredMode: AmountInputMode
  mode: AmountInputMode
  isFiat: boolean
  canToggle: boolean
  setMode: (mode: AmountInputMode) => void
  toggleMode: () => void
}

export interface UseFiatAmountInputParams {
  dashValue: string
  onDashChange: (nextDash: string) => void
  forceDash?: boolean
  disabled?: boolean
  maxDuffsCap?: bigint | null
}

export interface UseFiatAmountInputResult {
  mode: AmountInputMode
  isFiat: boolean
  canToggle: boolean
  currency: string
  currencyCode: string
  currencySymbol: string
  displayValue: string
  hasTypedValue: boolean
  placeholder: string
  amountDuffs: bigint
  secondaryText: string | null
  emptySecondaryText: string
  fiatHint: FiatHintFormatter | null
  onInputChange: (raw: string) => void
  onToggleMode: () => void
  resetDraft: () => void
}

export interface AmountUnitSwitchProps {
  mode: AmountInputMode
  currencyCode: string
  canToggle: boolean
  onToggle: () => void
  disabled?: boolean
  size?: AmountUnitSwitchSize
  className?: string
}
