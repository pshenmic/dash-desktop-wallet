import { DashLogo } from 'dash-ui-kit/react'
import { CurrencySwapIcon } from '@renderer/components/dash-ui-kit-extended'
import {
  AMOUNT_UNIT_SWITCH_CLASSES,
  switchToCurrencyAria,
  switchToDashAria,
} from '@renderer/constants/amountInput'
import { DASH_UNIT } from '@renderer/constants/balance'
import { AmountInputMode } from '@renderer/enums/AmountInputMode'
import type { AmountUnitSwitchProps } from '@renderer/types/AmountInput'

export default function AmountUnitSwitch({
  mode,
  currencyCode,
  canToggle,
  onToggle,
  disabled = false,
  size = 'md',
  className = '',
}: AmountUnitSwitchProps): React.JSX.Element {
  const isFiat = mode === AmountInputMode.Fiat
  const isInteractive = canToggle && !disabled
  const styles = AMOUNT_UNIT_SWITCH_CLASSES[size]

  const content = isFiat ? (
    <span>{currencyCode}</span>
  ) : (
    <>
      <DashLogo size={styles.logoSize} color="currentColor" containerClassName="shrink-0" />
      <span>{DASH_UNIT}</span>
    </>
  )

  if (!isInteractive) {
    return (
      <span className={`${styles.static} ${className}`.trim()}>
        {content}
      </span>
    )
  }

  const label = isFiat ? switchToDashAria() : switchToCurrencyAria(currencyCode)

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className={`${styles.interactive} ${className}`.trim()}
    >
      {content}
      <CurrencySwapIcon size={styles.iconSize} className="shrink-0 opacity-70" />
    </button>
  )
}
