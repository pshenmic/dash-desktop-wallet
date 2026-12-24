import { useId } from 'react'
import { Button, Text } from '@renderer/components/dash-ui-kit-extended'
import AmountUnitSwitch from '@renderer/components/ui/AmountUnitSwitch'
import {
  FIAT_CURRENCY_PREFIX_CLASS,
  SECONDARY_EQUIVALENT_BUTTON_CLASS,
  switchToCurrencyAria,
  switchToDashAria,
} from '@renderer/constants/amountInput'
import { RECEIVE_INVOICE_ADDRESS_LABELS } from '@renderer/constants/receiveInvoice'
import { RECEIVE_FORM_COPY, RECEIVE_LABEL_MAX_LENGTH } from '@renderer/constants/receivePage'
import { FIELD_CONTROL_HEIGHT } from '@renderer/constants/surfaces'
import { useFiatAmountInput } from '@renderer/hooks/useFiatAmountInput'
import type { ReceiveRequestFormProps } from '@renderer/types/ReceiveRequest'
import { corePaymentUri, receiveAmountParam } from '@renderer/utils/receiveInvoice'
import ReceiveAddressPanel from './ReceiveAddressPanel'

export default function ReceiveRequestForm({
  address,
  kind,
  label,
  amount,
  busy = false,
  error = null,
  headerExtra,
  extraFields,
  hasExtraValues = false,
  note,
  submitDisabled = false,
  submitLabel,
  onLabelChange,
  onAmountChange,
  onClear,
  onSubmit,
}: ReceiveRequestFormProps): React.JSX.Element {
  const idPrefix = useId()
  const disabled = busy || submitDisabled
  const amountInput = useFiatAmountInput({
    dashValue: amount,
    onDashChange: onAmountChange,
    disabled: busy,
  })
  const hasValues = label.trim().length > 0 || amountInput.hasTypedValue || hasExtraValues
  const amountParam = receiveAmountParam(amount)
  const trimmedLabel = label.trim() || null
  const paymentUri = corePaymentUri(address, amountParam, trimmedLabel)
  const swapLabel = amountInput.isFiat
    ? switchToDashAria()
    : switchToCurrencyAria(amountInput.currencyCode)

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (disabled) return
    onSubmit()
  }

  const handleClear = (): void => {
    amountInput.resetDraft()
    onClear()
  }

  return (
    <form onSubmit={handleSubmit} className={"w-full"}>
      <ReceiveAddressPanel
        address={address}
        wideAddress={kind !== 'core'}
        title={RECEIVE_FORM_COPY.title}
        addressLabel={RECEIVE_INVOICE_ADDRESS_LABELS[kind]}
        addressBadge={headerExtra}
        label={trimmedLabel}
        amount={amountParam}
        paymentLink={paymentUri}
        disabled={disabled}
      >
        <label htmlFor={`${idPrefix}-label`} className={"flex flex-col gap-2"}>
          <Text size={12} weight={"medium"} color={"brand"} opacity={50}>
            {RECEIVE_FORM_COPY.labelField}
          </Text>
          <input
            id={`${idPrefix}-label`}
            type={"text"}
            maxLength={RECEIVE_LABEL_MAX_LENGTH}
            placeholder={RECEIVE_FORM_COPY.labelPlaceholder}
            value={label}
            disabled={busy}
            onChange={(e) => onLabelChange(e.target.value)}
            className={`${FIELD_CONTROL_HEIGHT} w-full rounded-[.875rem] dash-block px-4 py-3.5 text-sm font-medium dash-text-default outline-none placeholder:text-current placeholder:opacity-40 focus-visible:ring-2 focus-visible:ring-dash-brand dark:focus-visible:ring-dash-mint disabled:opacity-50`}
          />
        </label>

        <div className={"flex flex-col gap-2"}>
          <div className={"flex items-center justify-between gap-3"}>
            <label htmlFor={`${idPrefix}-amount`} className={"cursor-pointer"}>
              <Text size={12} weight={"medium"} color={"brand"} opacity={50}>
                {RECEIVE_FORM_COPY.amountField}
              </Text>
            </label>
            {amountInput.canToggle && amountInput.secondaryText != null && (
              <button
                type={"button"}
                onClick={amountInput.onToggleMode}
                disabled={busy}
                aria-label={swapLabel}
                title={swapLabel}
                className={SECONDARY_EQUIVALENT_BUTTON_CLASS}
              >
                {amountInput.secondaryText}
              </button>
            )}
          </div>
          <div className={`${FIELD_CONTROL_HEIGHT} flex items-center gap-2 rounded-[.875rem] dash-block px-4 focus-within:ring-2 focus-within:ring-dash-brand dark:focus-within:ring-dash-mint ${busy ? 'opacity-50' : ''}`}>
            {amountInput.isFiat && (
              <span className={`text-sm ${FIAT_CURRENCY_PREFIX_CLASS}`}>
                {amountInput.currencySymbol}
              </span>
            )}
            <input
              id={`${idPrefix}-amount`}
              type={"text"}
              inputMode={"decimal"}
              placeholder={amountInput.placeholder}
              value={amountInput.displayValue}
              disabled={busy}
              onChange={(e) => amountInput.onInputChange(e.target.value)}
              className={"min-w-0 flex-1 bg-transparent py-3.5 text-sm font-medium tabular-nums dash-text-default outline-none placeholder:text-current placeholder:opacity-40 disabled:cursor-default"}
            />
            <AmountUnitSwitch
              mode={amountInput.mode}
              currencyCode={amountInput.currencyCode}
              canToggle={amountInput.canToggle}
              onToggle={amountInput.onToggleMode}
              disabled={busy}
              size={"sm"}
            />
          </div>
        </div>

        {extraFields}

        {error && (
          <Text size={12} weight={"medium"} color={"red"}>
            {error}
          </Text>
        )}

        <div className={"mt-1 flex flex-wrap items-center justify-between gap-3"}>
          <div className={"flex items-center gap-2.5"}>
            <Button
              type={"submit"}
              disabled={disabled}
              variant={"solid"}
              colorScheme={"primary"}
              size={"compact"}
              className={"normal-case!"}
            >
              {busy ? RECEIVE_FORM_COPY.generatingButton : (submitLabel ?? RECEIVE_FORM_COPY.generateButton)}
            </Button>

            {hasValues && (
              <Button
                type={"button"}
                onClick={handleClear}
                disabled={busy}
                variant={"solid"}
                colorScheme={"lightBlue-mint"}
                size={"compact"}
                className={"normal-case!"}
              >
                {RECEIVE_FORM_COPY.clearButton}
              </Button>
            )}
          </div>

          {note}
        </div>
      </ReceiveAddressPanel>
    </form>
  )
}
