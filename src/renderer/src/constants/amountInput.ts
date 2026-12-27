import { AmountInputMode } from '../enums/AmountInputMode'
import type { AmountUnitSwitchSize } from '../types/AmountInput'

export const LS_AMOUNT_INPUT_MODE = 'wallet.amount.inputMode'
export const DEFAULT_AMOUNT_INPUT_MODE = AmountInputMode.Fiat
export const DASH_INPUT_MAX_DECIMALS = 8
export const ALLOCATION_DASH_COMPACT_DECIMALS = 4
export const AMOUNT_ZERO_VALUE = '0'
export const FIAT_TWO_DECIMAL_PLACEHOLDER = '0.00'
export const DECIMAL_NUMBER_PATTERN = /^\d*(?:\.\d*)?$/
export const BTC_CURRENCY_FRACTION_DIGITS = 8

const UNIT_SWITCH_INTERACTIVE =
  'inline-flex shrink-0 items-center justify-center font-medium dash-text-primary cursor-pointer outline-none transition-colors enabled:hover:dash-block-accent-10 focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40 disabled:cursor-default disabled:opacity-50'

const UNIT_SWITCH_STATIC =
  'inline-flex shrink-0 items-center justify-center font-medium dash-text-default opacity-70'

export const AMOUNT_UNIT_SWITCH_CLASSES: Record<
  AmountUnitSwitchSize,
  { interactive: string; static: string; logoSize: number; iconSize: number }
> = {
  md: {
    interactive: `gap-1.5 rounded-md dash-block-accent-5 px-2.5 py-1 text-xs leading-none ${UNIT_SWITCH_INTERACTIVE}`,
    static: `gap-1.5 text-sm leading-none ${UNIT_SWITCH_STATIC}`,
    logoSize: 16,
    iconSize: 12,
  },
  sm: {
    interactive: `gap-1 rounded-md dash-block-accent-5 px-2 py-1 text-xs leading-none ${UNIT_SWITCH_INTERACTIVE}`,
    static: `gap-1 text-xs leading-none ${UNIT_SWITCH_STATIC}`,
    logoSize: 13,
    iconSize: 11,
  },
  xs: {
    interactive: `gap-1 rounded-md dash-block-accent-5 px-2 py-[.3125rem] text-[.625rem] leading-none ${UNIT_SWITCH_INTERACTIVE}`,
    static: `gap-1 text-[.625rem] leading-none ${UNIT_SWITCH_STATIC}`,
    logoSize: 12,
    iconSize: 10,
  },
}

export const FIAT_CURRENCY_PREFIX_CLASS =
  'shrink-0 select-none font-bold leading-none dash-text-default opacity-50'

export const SECONDARY_EQUIVALENT_BUTTON_CLASS =
  'inline-flex items-center gap-1 text-xs font-medium tabular-nums dash-text-primary cursor-pointer rounded-md outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40 disabled:cursor-default disabled:opacity-50'

export const ALLOCATION_EQUIVALENT_PILL_BASE =
  'flex min-w-[5.25rem] shrink-0 items-center justify-end gap-1 rounded-lg dash-block px-2.5 py-1'

export const ALLOCATION_EQUIVALENT_SWAP_CLASS =
  `${ALLOCATION_EQUIVALENT_PILL_BASE} cursor-pointer outline-none transition-colors enabled:hover:dash-block-accent-10 focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40 disabled:cursor-default disabled:opacity-60`

export function switchToCurrencyAria(currencyCode: string): string {
  return `Switch amount input to ${currencyCode}`
}

export function switchToDashAria(): string {
  return 'Switch amount input to Dash'
}
