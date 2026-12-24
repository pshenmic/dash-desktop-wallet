import { Text } from "@renderer/components/dash-ui-kit-extended";
import { MAX_CHIP_CLASS } from "@renderer/constants/allocationAmountRow";
import { AMOUNT_ZERO_VALUE, FIAT_CURRENCY_PREFIX_CLASS } from "@renderer/constants/amountInput";
import type { AmountFieldProps } from "@renderer/types/Amount";

export default function AmountField({
  value,
  onChange,
  onMax,
  unit,
  prefix,
  secondaryEquivalent,
  placeholder = AMOUNT_ZERO_VALUE,
  disabled = false,
  ariaLabel = 'Amount',
  maxLabel = 'Max',
  maxDisabled = false,
  caption,
}: AmountFieldProps): React.JSX.Element {
  return (
    <div className={"dash-block rounded-2xl px-5 py-3.5"}>
      <div className="flex min-h-4 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Text size={12} weight={"medium"} color={"brand"} opacity={50}>Amount</Text>
        {caption}
      </div>
      <div className={"flex items-center gap-3 mt-1.5"}>
        <div className={"flex flex-1 min-w-0 items-center gap-1.5"}>
          {prefix != null && prefix !== '' && (
            typeof prefix === 'string'
              ? <span className={`text-[2rem] ${FIAT_CURRENCY_PREFIX_CLASS}`}>{prefix}</span>
              : prefix
          )}
          <input
            aria-label={ariaLabel}
            value={value}
            onChange={onChange}
            disabled={disabled}
            inputMode={"decimal"}
            placeholder={placeholder}
            className={"flex-1 min-w-0 bg-transparent outline-none font-bold tabular-nums leading-none dash-text-default placeholder:opacity-30 disabled:cursor-default text-[2rem]"}
          />
        </div>
        <div className={"shrink-0 flex items-center"}>{unit}</div>
        {!disabled && (
          <button
            type={"button"}
            onClick={onMax}
            disabled={maxDisabled}
            className={MAX_CHIP_CLASS}
          >
            {maxLabel}
          </button>
        )}
      </div>
      {secondaryEquivalent != null && (
        <div className="mt-1.5 flex min-h-4 items-center">
          {secondaryEquivalent}
        </div>
      )}
    </div>
  )
}
