import { useEffect, useId, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { PlatformSendResult } from '@renderer/api/types'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import Alert from '@renderer/components/ui/Alert'
import CreditsAmount from '@renderer/components/ui/CreditsAmount'
import RetryButton from '@renderer/components/ui/RetryButton'
import Spinner from '@renderer/components/ui/Spinner'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MASTERNODE_WITHDRAWAL_COPY } from '@renderer/constants/identities'
import {
  MASTERNODE_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_YOUR_ADDRESSES_HEADING,
} from '@renderer/constants/masternodeAddresses'
import { WITHDRAWAL_SUCCESS_NOTE } from '@renderer/constants/sendPages'
import { CHIP_ACTION, FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { DestinationKind } from '@renderer/enums/DestinationKind'
import { ModalSize } from '@renderer/enums/ModalSize'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import { useFiat } from '@renderer/hooks/useFiat'
import { refreshMasternodeIdentities } from '@renderer/hooks/useMasternodeIdentities'
import { useOperationFee } from '@renderer/hooks/useOperationFee'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { WithdrawMasternodeIdentityModalProps } from '@renderer/types/Identities'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { creditsToDash, creditsToDuffs, dashToDuffs, davToDash, duffsToCredits } from '@renderer/utils/balance'
import { platformTransactionUrl } from '@renderer/utils/explorer'
import {
  MASTERNODE_MIN_WITHDRAWAL_CREDITS,
  validateMasternodeWithdrawal,
} from '@renderer/utils/masternodeIdentityView'

export default function WithdrawMasternodeIdentityModal({
  walletId,
  identity,
  open,
  onClose,
}: WithdrawMasternodeIdentityModalProps): React.JSX.Element {
  const amountInputId = useId()
  const { status } = useAuth()
  const network = status?.network ?? null
  const { format: formatFiat, rateReady, currency } = useFiat()

  const {
    options,
    defaultPayoutAddress,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(open ? walletId : undefined)

  const [toAddress, setToAddress] = useState('')
  const [touchedDestination, setTouchedDestination] = useState(false)
  const [amountText, setAmountText] = useState('')

  useEffect(() => {
    if (!open) return
    setAmountText('')
    setTouchedDestination(false)
    setToAddress(defaultPayoutAddress ?? '')
  }, [open, identity.identifier])

  useEffect(() => {
    if (!open || touchedDestination || toAddress !== '' || defaultPayoutAddress == null) return
    setToAddress(defaultPayoutAddress)
  }, [open, touchedDestination, toAddress, defaultPayoutAddress])

  const trimmedTo = toAddress.trim()
  const parsedAmountCredits = duffsToCredits(dashToDuffs(amountText))
  const quoteAmountCredits = parsedAmountCredits > 0n
    ? parsedAmountCredits
    : MASTERNODE_MIN_WITHDRAWAL_CREDITS

  const preliminaryValidation = useMemo(
    () => validateMasternodeWithdrawal({
      toAddress,
      amountText,
      balanceCredits: identity.balance.amount,
      feeCredits: null,
      feeLoading: false,
      feeErr: null,
      network,
    }),
    [toAddress, amountText, identity.balance.amount, network],
  )

  const {
    feeCredits,
    loading: feeLoading,
    err: feeErr,
    retry: retryFee,
  } = useOperationFee(open ? walletId : null, open ? TransferOperation.IdentityWithdrawal : null, {
    destinationValid: preliminaryValidation.destinationValid,
    recipient: trimmedTo,
    amountCredits: quoteAmountCredits,
    identityId: identity.identifier,
  })

  const validation = useMemo(
    () => validateMasternodeWithdrawal({
      toAddress,
      amountText,
      balanceCredits: identity.balance.amount,
      feeCredits,
      feeLoading,
      feeErr,
      network,
    }),
    [toAddress, amountText, identity.balance.amount, feeCredits, feeLoading, feeErr, network],
  )

  const recipientCopy = useMemo(
    () => ({
      ...MASTERNODE_PAYOUT_RECIPIENT_COPY,
      label: MASTERNODE_WITHDRAWAL_COPY.destinationLabel,
    }),
    [],
  )

  const run = async (password: string): Promise<PlatformSendResult> => {
    const result = await API.withdrawIdentityCredits(
      walletId,
      identity.identifier,
      validation.trimmedTo,
      validation.amountCredits,
      password,
    )
    void refreshMasternodeIdentities(walletId)
    void refreshBalance(walletId)
    return result
  }

  const availableApprox = rateReady
    ? formatApproxFiat(formatFiat(creditsToDuffs(identity.balance.amount)), currency)
    : null

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3.5'}>
      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {MASTERNODE_WITHDRAWAL_COPY.identityIdLabel}
          </Text>
          <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
            {identity.identifier}
          </HighlightedIdentifier>
        </div>
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {MASTERNODE_WITHDRAWAL_COPY.availableBalanceLabel}
          </Text>
          <div className={'flex items-baseline gap-2'}>
            <Text size={14} weight={'extrabold'} color={'brand'}>
              <CreditsAmount credits={identity.balance.amount} compact showFiat={false} align={'end'} />
            </Text>
            {availableApprox && (
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                {availableApprox}
              </Text>
            )}
          </div>
        </div>
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {MASTERNODE_WITHDRAWAL_COPY.destinationLabel}
        </Text>
        <RecipientInput
          compact
          value={toAddress}
          valueBadge={badgeFor(toAddress)}
          onChange={(next) => {
            setTouchedDestination(true)
            setToAddress(next)
          }}
          data={recipientCopy}
          destination={DestinationKind.CoreAddress}
          ariaLabel={MASTERNODE_WITHDRAWAL_COPY.destinationLabel}
          ownOptions={options}
          ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
          ownOptionsLoading={addressesLoading}
          ownOptionsError={addressesError}
          onRetryOwnOptions={retryAddresses}
          invalid={validation.addressError != null}
        />
        {validation.addressError != null && (
          <Text size={12} weight={'medium'} className={'text-dash-red'}>
            {validation.addressError}
          </Text>
        )}
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex items-center justify-between gap-2'}>
          <label htmlFor={amountInputId}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_WITHDRAWAL_COPY.amountLabel}
            </Text>
          </label>
          <button
            type={'button'}
            disabled={feeLoading || validation.maxWithdrawableDuffs <= 0n}
            onClick={() => setAmountText(davToDash(validation.maxWithdrawableDuffs))}
            className={`${CHIP_ACTION} disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {MASTERNODE_WITHDRAWAL_COPY.maxButton}
          </button>
        </div>
        <div
          className={`flex items-center justify-between gap-3 ${FIELD_COMPACT} ${validation.amountError != null ? FIELD_INVALID : ''}`}
        >
          <input
            id={amountInputId}
            type={'text'}
            inputMode={'decimal'}
            value={amountText}
            onChange={event => setAmountText(event.target.value)}
            placeholder={MASTERNODE_WITHDRAWAL_COPY.amountPlaceholder}
            autoComplete={'off'}
            className={'h-full w-full min-w-0 bg-transparent text-sm font-medium outline-none dash-text-default tabular-nums placeholder:text-current placeholder:opacity-40'}
          />
          <Text size={12} weight={'bold'} color={'brand'} opacity={50} className={'shrink-0'}>
            {DASH_UNIT}
          </Text>
        </div>

        <div className={'flex flex-wrap items-center justify-between gap-2 px-0.5'}>
          <div className={'flex items-center gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_WITHDRAWAL_COPY.estimatedFeeLabel}
            </Text>
            {feeLoading ? (
              <span className={'inline-flex items-center gap-1.5'}>
                <Spinner size={12} />
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {MASTERNODE_WITHDRAWAL_COPY.feePendingLabel}
                </Text>
              </span>
            ) : feeErr != null ? (
              <span className={'inline-flex items-center gap-1.5'}>
                <Text size={12} weight={'medium'} className={'text-dash-red'}>{feeErr}</Text>
                <RetryButton onRetry={retryFee} />
              </span>
            ) : (
              <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                {feeCredits != null ? `${creditsToDash(feeCredits)} ${DASH_UNIT}` : '—'}
              </Text>
            )}
          </div>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
            {`${MASTERNODE_WITHDRAWAL_COPY.minimumWithdrawalPrefix} ${creditsToDash(MASTERNODE_MIN_WITHDRAWAL_CREDITS)} ${DASH_UNIT}`}
          </Text>
        </div>

        {validation.amountError != null && (
          <Text size={12} weight={'medium'} className={'text-dash-red'}>
            {validation.amountError}
          </Text>
        )}
      </div>

      <Alert
        tone={AlertTone.Info}
        icon={<InfoCircleIcon size={14} />}
        title={MASTERNODE_WITHDRAWAL_COPY.noticeTitle}
        description={WITHDRAWAL_SUCCESS_NOTE}
      />
    </div>
  )

  return (
    <SignedActionModal<PlatformSendResult>
      open={open}
      onClose={onClose}
      size={ModalSize.Lg}
      title={MASTERNODE_WITHDRAWAL_COPY.modalTitle}
      description={MASTERNODE_WITHDRAWAL_COPY.modalDescription}
      edit={{
        content: editContent,
        continueLabel: MASTERNODE_WITHDRAWAL_COPY.reviewButton,
        canContinue: validation.canContinue,
      }}
      summary={
        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          <div className={'flex items-start justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {MASTERNODE_WITHDRAWAL_COPY.summaryFromLabel}
            </Text>
            <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
              {identity.identifier}
            </HighlightedIdentifier>
          </div>
          <div className={'flex items-start justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {MASTERNODE_WITHDRAWAL_COPY.summaryToLabel}
            </Text>
            <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
              {validation.trimmedTo}
            </HighlightedIdentifier>
          </div>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_WITHDRAWAL_COPY.summaryAmountLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${davToDash(validation.amountDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_WITHDRAWAL_COPY.summaryFeeLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${creditsToDash(feeCredits ?? 0n)} ${DASH_UNIT}`}
            </Text>
          </div>
          <div className={'flex items-center justify-between gap-4 border-t border-dash-primary-dark-blue/10 dark:border-white/10 pt-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_WITHDRAWAL_COPY.summaryTotalLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${creditsToDash(validation.totalDebitCredits)} ${DASH_UNIT}`}
            </Text>
          </div>
        </div>
      }
      confirmLabel={MASTERNODE_WITHDRAWAL_COPY.confirmButton}
      confirmDisabled={!validation.canContinue}
      inlineErrors
      pendingLabel={MASTERNODE_WITHDRAWAL_COPY.pendingLabel}
      run={run}
      renderDone={result => ({
        headline: MASTERNODE_WITHDRAWAL_COPY.doneHeadline,
        note: WITHDRAWAL_SUCCESS_NOTE,
        details: [
          { label: MASTERNODE_WITHDRAWAL_COPY.summaryAmountLabel, value: `${creditsToDash(result.amountCredits)} ${DASH_UNIT}` },
          { label: MASTERNODE_WITHDRAWAL_COPY.summaryFeeLabel, value: `${creditsToDash(result.feeCredits)} ${DASH_UNIT}` },
          {
            label: MASTERNODE_WITHDRAWAL_COPY.summaryToLabel,
            value: <HighlightedIdentifier className={'min-w-0 font-mono! text-xs! break-all'}>{result.toAddress}</HighlightedIdentifier>,
          },
        ],
        hash: {
          value: result.stHash,
          label: MASTERNODE_WITHDRAWAL_COPY.stHashLabel,
          explorerUrl: network == null ? null : platformTransactionUrl(result.stHash, network),
        },
      })}
    />
  )
}
