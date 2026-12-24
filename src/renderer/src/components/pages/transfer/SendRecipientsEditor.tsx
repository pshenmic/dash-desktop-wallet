import { PlusIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useAddressBook } from '@renderer/hooks/useAddressBook'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DestinationKind } from '@renderer/enums/DestinationKind'
import { DESTINATION_PLACEHOLDERS, sendPageData } from '@renderer/constants/sendPages'
import { SEND_AMOUNT_PATTERN } from '@renderer/constants/sendRecipients'
import { ADDRESS_INPUT, ADDRESS_INPUT_TEXT_SIZES, FIELD_SUBTLE, RECIPIENT_AUTOCOMPLETE_MIN_CHARS } from '@renderer/constants/addressField'
import { CHIP_ACTION, SURFACE_PANEL } from '@renderer/constants/surfaces'
import type { SendRecipientsEditorProps } from '@renderer/types/SendRecipients'
import { formatDashAmountWithFiat } from '@renderer/utils/amountInput'
import { creditsToDuffs, dashToDuffs, davToDash, duffsToCredits } from '@renderer/utils/balance'
import { isValidDestinationAddress } from '@renderer/utils/destinationAddress'
import { autocompleteContacts } from '@renderer/utils/matchingContacts'
import { availableOwnRecipientOptions, matchingOwnOptions, recipientAddressBadge } from '@renderer/utils/ownRecipients'
import { capSendAmount, recipientPercent, recipientRemainingDuffs, recipientSliderAmount, recipientTotalDuffs } from '@renderer/utils/sendRecipients'
import { findDuplicateRecipients } from '@renderer/utils/uriRouting'
import AllocationAmountRow from '@renderer/components/ui/AllocationAmountRow'
import CreditsAmount from '@renderer/components/ui/CreditsAmount'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import DenominationChips from '@renderer/components/ui/DenominationChips'
import RecipientInput from './RecipientInput'

export default function SendRecipientsEditor({
  recipients,
  errors,
  limit,
  destination,
  budgetDuffs,
  feeRecipientId,
  feeCredits,
  budgetIsEstimate,
  amountDenominations,
  ownOptions,
  ownOptionsLoading = false,
  ownOptionsError = null,
  onRetryOwnOptions,
  addressLabels,
  fiatHint,
  headerAction,
  beforeRecipients,
  onChange,
}: SendRecipientsEditorProps): React.JSX.Element {
  const {status} = useAuth()
  const { contacts } = useAddressBook()
  const { isBalanceVisible } = useBalanceVisibility()
  const network = status?.network ?? null
  const isValidForDestination = (address: string): boolean => isValidDestinationAddress(destination, address, network)
  const recipientData = {...sendPageData.recipient, placeholder: DESTINATION_PLACEHOLDERS[destination][network ?? 'testnet']}
  const update = (id: string, field: 'address' | 'amount', value: string): void => {
    onChange(recipients.map(recipient => recipient.id === id ? {...recipient, [field]: value} : recipient))
  }
  const addRecipient = (): void => {
    onChange([...recipients, {id: crypto.randomUUID(), address: '', amount: ''}])
  }
  const clearAllRecipients = (): void => {
    onChange([{id: crypto.randomUUID(), address: '', amount: ''}])
  }
  const duplicateSummary = findDuplicateRecipients(
    recipients,
    destination === DestinationKind.PlatformAddress,
  )
  const duplicateKeys = new Set(
    duplicateSummary.duplicates.map((addr) =>
      destination === DestinationKind.PlatformAddress ? addr.toLowerCase() : addr,
    ),
  )

  return (
    <div className={`mx-auto flex w-full max-w-170 min-w-0 flex-col ${SURFACE_PANEL}`}>
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-medium dash-text-default">
          <span>Recipients ({recipients.length}/{limit})</span>
          <span className="opacity-50">
            {' · '}
            <SensitiveValue hidden={!isBalanceVisible} size="subtext" label="Total hidden">
              {`${davToDash(recipientTotalDuffs(recipients))} Dash`}
            </SensitiveValue>
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-4">
          {headerAction}
          {recipients.length > 1 && (
            <button
              type="button"
              onClick={clearAllRecipients}
              className="shrink-0 cursor-pointer text-xs font-medium dash-text-primary hover:opacity-70 focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40"
            >
              Clear All
            </button>
          )}
          {limit > 1 && (
            <button
              type="button"
              disabled={recipients.length >= limit}
              onClick={addRecipient}
              title={`${recipients.length} of ${limit} recipients`}
              className={`flex shrink-0 items-center gap-1.5 ${CHIP_ACTION} focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40 disabled:cursor-default disabled:opacity-50`}
            >
              <PlusIcon size={12} color="currentColor" />
              Add Recipient
            </button>
          )}
        </div>
      </div>
      {beforeRecipients && <div className="mb-3 shrink-0">{beforeRecipients}</div>}
      <div className="flex min-w-0 flex-col gap-3">
        {recipients.map((recipient, index) => {
          const amount = dashToDuffs(recipient.amount)
          const remaining = budgetDuffs == null ? null : recipientRemainingDuffs(recipients, recipient.id, budgetDuffs)
          const percent = recipientPercent(amount, budgetDuffs, true)
          const isFeeRecipient = feeRecipientId === recipient.id && feeCredits != null
          const receivedCredits = duffsToCredits(amount) - (feeCredits ?? 0n)
          const creatingIdentity = destination === DestinationKind.NewIdentity
          const recipientOwnOptions = availableOwnRecipientOptions(ownOptions, recipients, recipient.id)
          const hasOwnMatch = recipientOwnOptions != null && matchingOwnOptions(recipientOwnOptions, recipient.address).length > 0
          const hasContactMatch = autocompleteContacts(contacts, recipient.address, isValidForDestination).length > 0
          const hasQueryMatch =
            recipient.address.trim().length >= RECIPIENT_AUTOCOMPLETE_MIN_CHARS
            && !isValidForDestination(recipient.address)
            && (hasOwnMatch || hasContactMatch)
          const addressError = !creatingIdentity && recipient.address.length > 0 && !hasQueryMatch && errors[index]?.address
          const amountError = recipient.amount.length > 0 && errors[index]?.amount
          const recipientBadge = recipientAddressBadge(recipient.address, addressLabels, contacts)
          let recipientLabel = `Recipient ${index + 1}`
          let inputLabel = `Recipient ${index + 1} address`
          if (destination === DestinationKind.Identity) {
            recipientLabel += ' identity ID'
            inputLabel = recipientLabel
          } else if (creatingIdentity) {
            inputLabel = `Recipient ${index + 1} new identity`
          }
          let allocationHint = 'Share of available funds'
          if (budgetIsEstimate) allocationHint += ' · Fee not included yet'
          else if (remaining != null) allocationHint += ` · Up to ${formatDashAmountWithFiat(remaining, fiatHint)} for this recipient`

          const changeAmount = (value: string): void => {
            if (SEND_AMOUNT_PATTERN.test(value)) {
              update(recipient.id, 'amount', remaining == null || budgetIsEstimate ? value : capSendAmount(value, remaining))
            }
          }
          const useRemaining = (): void => {
            if (remaining != null) update(recipient.id, 'amount', davToDash(remaining))
          }
          const changePercent = (percent: number): void => {
            if (budgetDuffs == null) return
            update(recipient.id, 'amount', recipientSliderAmount(recipients, recipient.id, budgetDuffs, percent))
          }

          const recipientField = creatingIdentity
            ? (
              <div className={`flex items-center ${FIELD_SUBTLE}`}>
                <input aria-label={inputLabel} value="New identity" readOnly className={`${ADDRESS_INPUT} ${ADDRESS_INPUT_TEXT_SIZES[12]} opacity-50`} />
              </div>
            )
            : (
              <RecipientInput
                compact
                appearance="subtle"
                destination={destination}
                ariaLabel={inputLabel}
                value={recipient.address}
                valueBadge={recipientBadge}
                onChange={value => update(recipient.id, 'address', value)}
                validate={isValidForDestination}
                invalid={!!addressError}
                valueAvatar={destination === DestinationKind.Identity}
                ownOptions={recipientOwnOptions}
                ownOptionsHeading={destination === DestinationKind.Identity ? 'Your identities' : 'Your addresses'}
                ownOptionsLoading={ownOptionsLoading}
                ownOptionsError={ownOptionsError}
                onRetryOwnOptions={onRetryOwnOptions}
                data={recipientData}
              />
            )

          const normalizedRecipientAddr =
            destination === DestinationKind.PlatformAddress
              ? recipient.address.trim().toLowerCase()
              : recipient.address.trim()
          const isDuplicate = normalizedRecipientAddr.length > 0 && duplicateKeys.has(normalizedRecipientAddr)

          return (
            <section key={recipient.id} className="flex min-w-0 flex-col gap-3 rounded-[.875rem] dash-block px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Text size={12} weight="medium" color="brand" opacity={50}>{recipientLabel}</Text>
                  {isDuplicate && destination !== DestinationKind.PlatformAddress && (
                    <CustomBadge text="Duplicate" variant="warning" size="xs" />
                  )}
                </div>
                {recipients.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove recipient ${index + 1}`}
                    onClick={() => onChange(recipients.filter(row => row.id !== recipient.id))}
                    className="cursor-pointer text-xs dash-text-primary hover:opacity-70 focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                {recipientField}
                {addressError && (
                  <Text size={12} weight="medium" color="red" className="block px-1">{addressError}</Text>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                {amountDenominations != null && (
                  <DenominationChips
                    denominations={amountDenominations}
                    selected={duffsToCredits(amount)}
                    onSelect={denomination => update(recipient.id, 'amount', davToDash(creditsToDuffs(denomination)))}
                  />
                )}
                <AllocationAmountRow
                  value={recipient.amount}
                  onChange={changeAmount}
                  fiatDuffs={amount}
                  ariaLabel={`Recipient ${index + 1} amount`}
                  invalid={!!amountError}
                  disabled={budgetDuffs == null}
                  allowFiatSwitch={amountDenominations == null}
                  maxDuffsCap={remaining == null || budgetIsEstimate ? null : remaining}
                  slider={amountDenominations == null ? {
                    percent,
                    onPercentChange: changePercent,
                    disabled: budgetDuffs == null || budgetDuffs <= 0n,
                    label: `Recipient ${index + 1} amount percentage`,
                    valueText: `${percent}% · ${allocationHint}`,
                    title: allocationHint,
                    onMax: useRemaining,
                    maxDisabled: remaining == null || budgetIsEstimate,
                    maxTitle: 'Use remaining',
                  } : undefined}
                />
                {amountDenominations == null && (
                  <Text size={10} weight="medium" color="brand" opacity={50} className="px-0.5 tabular-nums">{allocationHint}</Text>
                )}
                {isFeeRecipient && (
                  <Text size={10} weight="medium" color="brand" className="px-0.5">
                    Estimated receives: <CreditsAmount credits={receivedCredits} exact /> (fee deducted)
                  </Text>
                )}
                {amountError && (
                  <Text size={12} weight="medium" color="red" className="px-1">{amountError}</Text>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
