import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { WithdrawAllDestination, WithdrawAllResultDto } from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  HighlightedIdentifier,
  Input,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  REWARD_SKIP_REASON_LABELS,
  WITHDRAW_ALL_COPY,
} from '@renderer/constants/masternodeEnhancements'
import {
  MASTERNODE_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_YOUR_ADDRESSES_HEADING,
} from '@renderer/constants/masternodeAddresses'
import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTER_WIZARD_PANEL_CLASSES } from '@renderer/constants/masternodeRegistration'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { refreshMasternodeRewards, refreshMasternodeWithdrawals } from '@renderer/hooks/useMasternodeRewards'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { WithdrawAllRewardsModalProps } from '@renderer/types/MasternodeEnhancements'
import { isValidDashAddress } from '@renderer/utils/address'
import { creditsToDash, creditsToDuffs, formatCompactCredits } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'

export default function WithdrawAllRewardsModal({
  walletId,
  open,
  onClose,
  summary,
  preselectedProTxHash,
}: WithdrawAllRewardsModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? undefined
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const {
    options: addressOptions,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(open ? walletId : undefined)

  const items = summary?.items ?? []
  const eligible = useMemo(() => items.filter(item => item.canWithdraw && item.identityId != null), [items])

  const defaultSelection = (): string[] => {
    if (preselectedProTxHash != null) {
      const match = eligible.find(item => item.proTxHash.toLowerCase() === preselectedProTxHash.toLowerCase())
      return match ? [match.proTxHash] : []
    }
    return eligible.map(item => item.proTxHash)
  }

  const [selected, setSelected] = useState<string[]>(defaultSelection)
  const [destinationKind, setDestinationKind] = useState<'payout' | 'address'>('payout')
  const [customAddress, setCustomAddress] = useState('')
  const [step, setStep] = useState<'select' | 'confirm' | 'done'>('select')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<WithdrawAllResultDto | null>(null)

  const resetKey = open ? `${preselectedProTxHash ?? 'all'}` : null
  const [seenResetKey, setSeenResetKey] = useState<string | null>(resetKey)
  if (resetKey !== seenResetKey) {
    setSeenResetKey(resetKey)
    if (resetKey != null) {
      setSelected(defaultSelection())
      setDestinationKind('payout')
      setCustomAddress('')
      setStep('select')
      setPassword('')
      setSubmitting(false)
      setError(null)
      setResult(null)
    }
  }

  const selectedItems = useMemo(
    () => eligible.filter(item => selected.includes(item.proTxHash)),
    [eligible, selected],
  )
  const totalCredits = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.claimableCredits, 0n),
    [selectedItems],
  )
  const totalFeeCredits = useMemo(
    () => selectedItems.reduce((sum, item) => sum + (item.feeCredits ?? 0n), 0n),
    [selectedItems],
  )

  const trimmedAddress = customAddress.trim()
  const customAddressValid = destinationKind === 'payout' || isValidDashAddress(trimmedAddress, network)
  const canContinue = selectedItems.length > 0 && customAddressValid

  const toggleNode = (proTxHash: string, checked: boolean): void => {
    setSelected(prev => checked ? [...new Set([...prev, proTxHash])] : prev.filter(hash => hash !== proTxHash))
  }

  const handleClose = (): void => {
    if (submitting) return
    onClose()
  }

  const handleSubmit = async (): Promise<void> => {
    if (password.length === 0 || submitting || selectedItems.length === 0) return
    setSubmitting(true)
    setError(null)
    try {
      const destination: WithdrawAllDestination = destinationKind === 'payout'
        ? { kind: 'payout' }
        : { kind: 'address', address: trimmedAddress }
      const batch = selectedItems.map(item => ({
        proTxHash: item.proTxHash,
        identityId: item.identityId!,
        amountCredits: item.claimableCredits,
        payoutAddress: item.payoutAddress,
      }))
      const outcome = await API.withdrawAllMasternodeRewards(walletId, batch, destination, password)
      setResult(outcome)
      setStep('done')
      setPassword('')
      void refreshMasternodeRewards(walletId)
      void refreshMasternodeWithdrawals(walletId)
      for (const item of selectedItems) {
        void refreshMasternodeWithdrawals(walletId, item.proTxHash)
      }
      void refreshBalance(walletId)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const formatAmount = (credits: bigint): string => `${creditsToDash(credits)} ${DASH_UNIT}`

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={preselectedProTxHash ? WITHDRAW_ALL_COPY.singleTitle : WITHDRAW_ALL_COPY.title}
      description={WITHDRAW_ALL_COPY.description}
      size={ModalSize.Lg}
      dismissible={!submitting}
    >
      {step === 'select' && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <div className={'flex flex-col gap-2'}>
            <div className={'flex items-center justify-between gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.nodesLabel}
              </Text>
              {eligible.length > 1 && (
                <div className={'flex items-center gap-2'}>
                  <button
                    type={'button'}
                    onClick={() => setSelected(eligible.map(item => item.proTxHash))}
                    className={'cursor-pointer text-xs font-medium text-dash-brand hover:underline dark:text-dash-mint'}
                  >
                    {WITHDRAW_ALL_COPY.selectAll}
                  </button>
                  <button
                    type={'button'}
                    onClick={() => setSelected([])}
                    className={'cursor-pointer text-xs font-medium text-dash-primary-dark-blue/50 hover:text-dash-primary-dark-blue dark:text-white/50 dark:hover:text-white'}
                  >
                    {WITHDRAW_ALL_COPY.clearAll}
                  </button>
                </div>
              )}
            </div>

            {items.length === 0 ? (
              <div className={SURFACE_SECTION}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                  {WITHDRAW_ALL_COPY.emptyEligible}
                </Text>
              </div>
            ) : (
              <div className={'flex max-h-[16rem] flex-col gap-2 overflow-y-auto pr-1'}>
                {items.map(item => {
                  const checked = selected.includes(item.proTxHash)
                  const duffs = creditsToDuffs(item.canWithdraw ? item.claimableCredits : item.balanceCredits)
                  return (
                    <div
                      key={item.proTxHash}
                      className={`flex items-start justify-between gap-3 ${SURFACE_ROW} ${item.canWithdraw ? '' : 'opacity-65'}`}
                    >
                      <div className={'flex min-w-0 flex-1 items-start gap-2.5'}>
                        <Checkbox
                          appearance={'subtle'}
                          checked={checked}
                          disabled={!item.canWithdraw}
                          onChange={next => toggleNode(item.proTxHash, next)}
                          label={<span className={'sr-only'}>{item.proTxHash}</span>}
                        />
                        <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                          <div className={'flex flex-wrap items-center gap-2'}>
                            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                              {item.serviceAddress ?? 'EvoNode'}
                            </Text>
                            {item.skipReason != null && (
                              <StatusPill tone={StatusPillTone.Inactive}>
                                {REWARD_SKIP_REASON_LABELS[item.skipReason]}
                              </StatusPill>
                            )}
                          </div>
                          <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! leading-3.5! break-all'}>
                            {item.proTxHash}
                          </HighlightedIdentifier>
                          {item.identityId != null && (
                            <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! leading-3.5! opacity-65 break-all'}>
                              {item.identityId}
                            </HighlightedIdentifier>
                          )}
                        </div>
                      </div>

                      <div className={'flex shrink-0 flex-col items-end gap-0.5 tabular-nums'}>
                        <Text size={12} weight={'extrabold'} color={'brand'}>
                          <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Reward hidden'}>
                            {formatAmount(item.canWithdraw ? item.claimableCredits : item.balanceCredits)}
                          </SensitiveValue>
                        </Text>
                        <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                          <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Credits hidden'}>
                            {`${formatCompactCredits(item.balanceCredits)} cr`}
                          </SensitiveValue>
                        </Text>
                        {rateReady && (
                          <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                            <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Fiat hidden'}>
                              {formatFiat(duffs)}
                            </SensitiveValue>
                          </Text>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className={'flex flex-col gap-2'}>
            <div className={'flex items-center justify-between gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.destinationLabel}
              </Text>
              <div className={REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedWrap}>
                <button
                  type={'button'}
                  onClick={() => setDestinationKind('payout')}
                  className={destinationKind === 'payout'
                    ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive
                    : REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive}
                >
                  {WITHDRAW_ALL_COPY.destinationPayout}
                </button>
                <button
                  type={'button'}
                  onClick={() => setDestinationKind('address')}
                  className={destinationKind === 'address'
                    ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive
                    : REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive}
                >
                  {WITHDRAW_ALL_COPY.destinationCustom}
                </button>
              </div>
            </div>

            {destinationKind === 'address' && (
              <RecipientInput
                compact
                value={customAddress}
                valueBadge={badgeFor(customAddress)}
                onChange={setCustomAddress}
                data={MASTERNODE_PAYOUT_RECIPIENT_COPY}
                ariaLabel={WITHDRAW_ALL_COPY.destinationCustom}
                validate={addr => isValidDashAddress(addr, network)}
                invalid={trimmedAddress !== '' && !customAddressValid}
                ownOptions={addressOptions}
                ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
                ownOptionsLoading={addressesLoading}
                ownOptionsError={addressesError}
                onRetryOwnOptions={retryAddresses}
              />
            )}
          </div>

          <div className={`flex flex-col gap-2 ${REGISTER_WIZARD_PANEL_CLASSES.reviewCard}`}>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.countLabel}
              </Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {String(selectedItems.length)}
              </Text>
            </div>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.totalLabel}
              </Text>
              <div className={'flex items-baseline gap-2 tabular-nums'}>
                <Text size={14} weight={'extrabold'} color={'brand'}>
                  <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Total hidden'}>
                    {formatAmount(totalCredits)}
                  </SensitiveValue>
                </Text>
                {rateReady && totalCredits > 0n && (
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Fiat hidden'}>
                      {formatFiat(creditsToDuffs(totalCredits))}
                    </SensitiveValue>
                  </Text>
                )}
              </div>
            </div>
            {totalFeeCredits > 0n && (
              <>
                <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
                <div className={'flex items-center justify-between gap-3'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {WITHDRAW_ALL_COPY.feeLabel}
                  </Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                    {formatAmount(totalFeeCredits)}
                  </Text>
                </div>
              </>
            )}
          </div>

          <ModalActions
            secondary={{ label: WITHDRAW_ALL_COPY.cancel, onClick: handleClose }}
            primary={{
              label: WITHDRAW_ALL_COPY.review,
              onClick: () => setStep('confirm'),
              disabled: !canContinue,
            }}
          />
        </div>
      )}

      {step === 'confirm' && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <div className={`flex flex-col gap-2.5 ${REGISTER_WIZARD_PANEL_CLASSES.reviewCard}`}>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.countLabel}
              </Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {String(selectedItems.length)}
              </Text>
            </div>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WITHDRAW_ALL_COPY.totalLabel}
              </Text>
              <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {formatAmount(totalCredits)}
              </Text>
            </div>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-start justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                {WITHDRAW_ALL_COPY.destinationLabel}
              </Text>
              {destinationKind === 'payout' ? (
                <Text size={12} weight={'extrabold'} color={'brand'}>
                  {WITHDRAW_ALL_COPY.destinationPayout}
                </Text>
              ) : (
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {trimmedAddress}
                </HighlightedIdentifier>
              )}
            </div>
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {WITHDRAW_ALL_COPY.passwordLabel}
            </Text>
            <Input
              type={'password'}
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError(null) }}
              placeholder={WITHDRAW_ALL_COPY.passwordPlaceholder}
              disabled={submitting}
              autoFocus
            />
          </div>

          {error != null && (
            <Alert tone={AlertTone.Error} icon={<CheckIcon size={14} />} title={'Withdrawal failed'} description={error} />
          )}

          <ModalActions
            secondary={{
              label: WITHDRAW_ALL_COPY.back,
              onClick: () => { setStep('select'); setError(null) },
              disabled: submitting,
            }}
            primary={{
              label: submitting ? WITHDRAW_ALL_COPY.submitting : WITHDRAW_ALL_COPY.submit,
              onClick: () => { void handleSubmit() },
              disabled: password.length === 0,
              loading: submitting,
            }}
          />
        </div>
      )}

      {step === 'done' && result != null && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <Alert
            tone={result.failedCount > 0 ? AlertTone.Warning : AlertTone.Success}
            icon={<CheckIcon size={16} color={'currentColor'} />}
            title={WITHDRAW_ALL_COPY.doneHeadline}
            description={`${WITHDRAW_ALL_COPY.sentLabel}: ${result.sentCount} · ${WITHDRAW_ALL_COPY.failedLabel}: ${result.failedCount} · ${WITHDRAW_ALL_COPY.totalWithdrawnLabel}: ${formatAmount(result.totalWithdrawnCredits)}`}
          />

          <div className={'flex max-h-[16rem] flex-col gap-2 overflow-y-auto pr-1'}>
            {result.results.map(row => (
              <div key={row.proTxHash} className={`flex flex-col gap-1.5 ${SURFACE_ROW}`}>
                <div className={'flex items-center justify-between gap-2'}>
                  <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all'}>
                    {row.proTxHash}
                  </HighlightedIdentifier>
                  <StatusPill
                    tone={row.status === 'sent'
                      ? StatusPillTone.Success
                      : row.status === 'failed'
                        ? StatusPillTone.Danger
                        : StatusPillTone.Inactive}
                  >
                    {row.status === 'sent'
                      ? WITHDRAW_ALL_COPY.sentLabel
                      : row.status === 'failed'
                        ? WITHDRAW_ALL_COPY.failedLabel
                        : WITHDRAW_ALL_COPY.skippedLabel}
                  </StatusPill>
                </div>
                {row.transitionHash != null && (
                  <div className={'flex items-center gap-1.5'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                      {WITHDRAW_ALL_COPY.transitionLabel}
                    </Text>
                    <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! break-all'}>
                      {row.transitionHash}
                    </HighlightedIdentifier>
                    <CopyButton text={row.transitionHash} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                  </div>
                )}
                {row.error != null && (
                  <Text size={12} weight={'medium'} color={'red'}>
                    {row.error}
                  </Text>
                )}
              </div>
            ))}
          </div>

          <div className={'flex justify-end'}>
            <Button type={'button'} size={'compact'} colorScheme={'brand'} onClick={handleClose}>
              {WITHDRAW_ALL_COPY.close}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
