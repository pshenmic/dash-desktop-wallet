import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { ListedUtxo } from '@renderer/api/types'
import { ChevronIcon, HighlightedIdentifier, InfoCircleIcon, SuccessIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyableError from '@renderer/components/ui/CopyableError'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import HashField from '@renderer/components/ui/HashField'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import PendingRow from '@renderer/components/ui/PendingRow'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MASTERNODE_LIST_COPY, REGISTER_MASTERNODE_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTER_WIZARD_PANEL_CLASSES } from '@renderer/constants/masternodeRegistration'
import { DISSOLVE_REGULAR_COPY } from '@renderer/constants/regularDissolve'
import { FIELD_COMPACT, POPOVER, POPOVER_OPTION, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { SignedActionPhase } from '@renderer/enums/SignedActionPhase'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import { refreshAddresses, useAdresses } from '@renderer/hooks/useAdresses'
import { invalidateAsyncCache } from '@renderer/hooks/useAsyncWithCache'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { DissolveRegularMasternodeModalProps, RegularDissolveResult } from '@renderer/types/RegularDissolve'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { transactionUrl } from '@renderer/utils/explorer'
import { formatStakeDashLabel, nodeCardTitle, nodeCollateralDisplay } from '@renderer/utils/masternodeNodes'
import { claimedReceiveAddresses } from '@renderer/utils/receiveDefaults'
import {
  calculateRegularDissolveNetDuffs,
  executeRegularDissolve,
  findCollateralUtxo,
  isUnusedReceivingAddress,
  pickFreshReceivingAddress,
  regularCollateralAmountDuffs,
  regularDissolveWarningText,
} from '@renderer/utils/regularDissolve'
import { recordPendingDissolve } from '@renderer/utils/sharedDissolve'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function DissolveRegularMasternodeModal({
  walletId,
  node,
  labelsByAddress,
  walletAddresses,
  open,
  onClose,
  onDissolved,
}: DissolveRegularMasternodeModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const { receiving } = useAdresses(open ? walletId : undefined)
  const { allRequests } = useReceiveRequests(open ? walletId : undefined)
  const claimedAddresses = useMemo(() => claimedReceiveAddresses(allRequests), [allRequests])

  const passwordId = useId()
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [phase, setPhase] = useState<SignedActionPhase>(SignedActionPhase.Confirm)
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [result, setResult] = useState<RegularDissolveResult | null>(null)
  const [selectedAddress, setSelectedAddress] = useState('')
  const [collateralUtxo, setCollateralUtxo] = useState<ListedUtxo | null>(null)
  const [feeDuffs, setFeeDuffs] = useState<bigint | null>(null)
  const [feeLoading, setFeeLoading] = useState(false)
  const [feeError, setFeeError] = useState<string | null>(null)
  const [seenOpen, setSeenOpen] = useState(false)

  useClickOutside(dropdownRef, () => setDropdownOpen(false))

  if (open !== seenOpen) {
    setSeenOpen(open)
    if (open) {
      setPhase(SignedActionPhase.Confirm)
      setPassword('')
      setPasswordInvalid(false)
      setActionError(null)
      setVerifying(false)
      setResult(null)
      setSelectedAddress('')
      setCollateralUtxo(null)
      setFeeDuffs(null)
      setFeeError(null)
      setDropdownOpen(false)
    }
  }

  const defaultAddress = useMemo(
    () => pickFreshReceivingAddress(receiving, claimedAddresses, labelsByAddress),
    [receiving, claimedAddresses, labelsByAddress],
  )
  const targetAddress = selectedAddress !== '' && receiving.some(entry => entry.address === selectedAddress)
    ? selectedAddress
    : defaultAddress

  const txid = node.collateralTxid
  const vout = node.collateralVout
  const outpoint = txid != null && vout != null ? `${txid}:${vout}` : null

  useEffect(() => {
    if (!open || txid == null || vout == null) return
    let cancelled = false
    API.getUtxos(walletId)
      .then((utxos) => {
        if (!cancelled) setCollateralUtxo(findCollateralUtxo(utxos, txid, vout))
      })
      .catch(() => {
        if (!cancelled) setCollateralUtxo(null)
      })
    return () => {
      cancelled = true
    }
  }, [open, walletId, txid, vout])

  useEffect(() => {
    if (!open || txid == null || vout == null || targetAddress === '') return
    let cancelled = false
    setFeeLoading(true)
    setFeeError(null)
    API.estimateFee(walletId, TransferOperation.CoreSend, {
      amountCredits: 0n,
      recipient: targetAddress,
      amountDuffs: 0n,
      coreSource: { kind: 'outpoints', outpoints: [{ txid, vout }] },
    })
      .then((quote) => {
        if (cancelled) return
        setFeeDuffs(quote.feeDuffs)
        if (quote.feeDuffs == null) setFeeError(DISSOLVE_REGULAR_COPY.feeUnavailable)
      })
      .catch((error) => {
        if (cancelled) return
        setFeeDuffs(null)
        setFeeError(getErrorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setFeeLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, walletId, txid, vout, targetAddress])

  const collateralDuffs = regularCollateralAmountDuffs(node, collateralUtxo)
  const netAmountDuffs = calculateRegularDissolveNetDuffs(collateralDuffs, feeDuffs)
  const netInvalid = netAmountDuffs != null && netAmountDuffs <= 0n
  const title = nodeCardTitle(node, labelsByAddress, walletAddresses)
  const busy = verifying || phase === SignedActionPhase.Sending
  const canSubmit = !busy
    && password.length > 0
    && txid != null
    && vout != null
    && targetAddress !== ''
    && !feeLoading
    && !netInvalid

  const requestClose = (): void => {
    if (busy) return
    onClose()
  }

  const finish = (): void => {
    if (result) onDissolved?.()
    onClose()
  }

  const submit = async (): Promise<void> => {
    if (!canSubmit || txid == null || vout == null) return
    setVerifying(true)
    setPasswordInvalid(false)
    setActionError(null)
    const secret = password
    try {
      const outcome = await executeRegularDissolve(
        {
          walletId,
          proTxHash: node.proTxHash,
          txid,
          vout,
          targetAddress,
          password: secret,
          fallbackFeeDuffs: feeDuffs,
        },
        {
          verifyWalletPassword: (id, pwd) => API.verifyWalletPassword(id, pwd),
          getUtxos: (id) => API.getUtxos(id),
          setUtxoLocked: (id, outTxid, outVout, locked) => API.setUtxoLocked(id, outTxid, outVout, locked),
          estimateFee: (id, op, params) => API.estimateFee(id, op, params),
          sendTransaction: (id, recipients, pwd, source) => API.sendTransaction(id, recipients, pwd, source),
          recordPendingDissolve,
          refreshAfterDissolve: (id) => {
            void refreshMasternodes(id)
            void refreshBalance(id)
            void refreshAddresses(id)
            invalidateAsyncCache('utxos', id)
          },
        },
      )

      if (!outcome.ok) {
        setPasswordInvalid(true)
        return
      }

      setPassword('')
      setResult(outcome.result)
      setPhase(SignedActionPhase.Done)
    } catch (error) {
      setActionError(getErrorMessage(error))
      setPhase(SignedActionPhase.Confirm)
    } finally {
      setVerifying(false)
    }
  }

  const selectedEntry = receiving.find(entry => entry.address === targetAddress) ?? null
  const selectedLabel = selectedEntry?.label?.trim() || labelsByAddress?.get(targetAddress)?.trim() || ''

  const body = phase === SignedActionPhase.Sending ? (
    <PendingRow label={DISSOLVE_REGULAR_COPY.pending} className={'mt-4'} />
  ) : phase === SignedActionPhase.Done && result != null ? (
    <>
      <div className={'mt-5 mb-1 flex flex-col items-center text-center'}>
        <div className={'success-pop'}>
          <SuccessIcon size={56} />
        </div>
        <Text size={16} weight={'extrabold'} color={'brand'} className={'mt-3 max-w-full wrap-anywhere'}>
          {DISSOLVE_REGULAR_COPY.doneHeadline}
        </Text>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'mt-1 max-w-full wrap-anywhere'}>
          {DISSOLVE_REGULAR_COPY.doneNote}
        </Text>
      </div>

      <div className={`mt-5 flex flex-col gap-[.75rem] ${SURFACE_SECTION}`}>
        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {REGISTER_MASTERNODE_COPY.networkFee}
          </Text>
          <Text size={12} weight={'medium'} color={'brand'} className={'min-w-0 text-right tabular-nums'}>
            {`${davToDash(result.feeDuffs)} ${DASH_UNIT}`}
          </Text>
        </div>
        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {DISSOLVE_REGULAR_COPY.netAmountLabel}
          </Text>
          <Text size={12} weight={'extrabold'} color={'brand'} className={'min-w-0 text-right tabular-nums'}>
            {`${davToDash(result.netAmountDuffs)} ${DASH_UNIT}`}
          </Text>
        </div>
        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 pt-0.5'}>
            {DISSOLVE_REGULAR_COPY.recipientLabel}
          </Text>
          <div className={'flex min-w-0 items-center gap-1.5'}>
            <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
              {result.targetAddress}
            </HighlightedIdentifier>
            <CopyButton text={result.targetAddress} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
          </div>
        </div>
        <HashField
          hash={result.txid}
          label={DISSOLVE_REGULAR_COPY.txidLabel}
          explorerUrl={network == null ? null : transactionUrl(result.txid, network)}
        />
      </div>

      <ModalActions primary={{ label: DISSOLVE_REGULAR_COPY.done, onClick: finish }} />
    </>
  ) : (
    <>
      <div className={'mt-4 flex flex-col gap-3'}>
        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={14} color={'currentColor'} />}
          title={DISSOLVE_REGULAR_COPY.warningTitle}
          description={regularDissolveWarningText(node.type)}
        />

        <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_REGULAR_COPY.typeLabel}
            </Text>
            <div className={'flex min-w-0 items-center gap-2'}>
              <MasternodeTypeIcon type={node.type} size={'sm'} />
              <Text size={12} weight={'extrabold'} color={'brand'} className={'truncate'}>
                {title}
              </Text>
              <span className={REGISTER_WIZARD_PANEL_CLASSES.pillBadge}>
                {DISSOLVE_REGULAR_COPY.soloBadge}
              </span>
            </div>
          </div>

          <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_REGULAR_COPY.collateralAmountLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {collateralDuffs != null ? formatStakeDashLabel(collateralDuffs) : nodeCollateralDisplay(node.type)}
            </Text>
          </div>

          {collateralUtxo != null && (
            <>
              <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
              <div className={'flex items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                  {DISSOLVE_REGULAR_COPY.lockStatusLabel}
                </Text>
                <span className={collateralUtxo.isLocked ? DISSOLVE_REGULAR_COPY.lockedBadgeClass : DISSOLVE_REGULAR_COPY.unlockedBadgeClass}>
                  {collateralUtxo.isLocked ? DISSOLVE_REGULAR_COPY.lockedBadge : DISSOLVE_REGULAR_COPY.unlockedBadge}
                </span>
              </div>
            </>
          )}

          {outpoint != null && (
            <>
              <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
              <div className={'flex items-start justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 pt-0.5'}>
                  {DISSOLVE_REGULAR_COPY.collateralOutpointLabel}
                </Text>
                <div className={'flex min-w-0 items-center gap-1.5'}>
                  <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                    {outpoint}
                  </HighlightedIdentifier>
                  <CopyButton text={outpoint} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                </div>
              </div>
            </>
          )}

          <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_REGULAR_COPY.feeLabel}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
              {feeLoading
                ? DISSOLVE_REGULAR_COPY.feeLoading
                : feeDuffs != null
                  ? `${davToDash(feeDuffs)} ${DASH_UNIT}`
                  : '—'}
            </Text>
          </div>

          <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_REGULAR_COPY.netAmountLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {netAmountDuffs != null && netAmountDuffs > 0n
                ? `${davToDash(netAmountDuffs)} ${DASH_UNIT}`
                : '—'}
            </Text>
          </div>
        </div>

        <div className={'flex flex-col gap-1.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {DISSOLVE_REGULAR_COPY.destinationLabel}
          </Text>
          {receiving.length === 0 ? (
            <div className={`text-xs font-medium text-dash-primary-dark-blue/50 dark:text-white/50 ${FIELD_COMPACT}`}>
              {DISSOLVE_REGULAR_COPY.noReceivingAddress}
            </div>
          ) : (
            <div className={'relative'} ref={dropdownRef}>
              <button
                type={'button'}
                aria-label={DISSOLVE_REGULAR_COPY.destinationLabel}
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen(current => !current)}
                className={`flex w-full items-center justify-between gap-3 text-left cursor-pointer transition-opacity hover:opacity-90 ${FIELD_COMPACT} h-auto! min-h-9 py-2`}
              >
                <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                  <HighlightedIdentifier className={'min-w-0 text-xs! font-medium! break-all'}>
                    {targetAddress || DISSOLVE_REGULAR_COPY.destinationPlaceholder}
                  </HighlightedIdentifier>
                  {(selectedLabel !== '' || (selectedEntry != null && isUnusedReceivingAddress(selectedEntry))) && (
                    <div className={'flex flex-wrap items-center gap-1.5'}>
                      {selectedEntry != null && isUnusedReceivingAddress(selectedEntry) && (
                        <CustomBadge text={DISSOLVE_REGULAR_COPY.unusedBadge} variant={'accent'} size={'xs'} />
                      )}
                      {selectedLabel !== '' && (
                        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                          {selectedLabel}
                        </Text>
                      )}
                    </div>
                  )}
                </div>
                <ChevronIcon
                  size={12}
                  color={'currentColor'}
                  className={`dash-text-default shrink-0 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {dropdownOpen && (
                <div className={`absolute left-0 right-0 top-[calc(100%+.375rem)] z-30 max-h-60 overflow-y-auto scrollbar-custom ${POPOVER}`}>
                  {receiving.map((entry) => {
                    const entryLabel = entry.label?.trim() || labelsByAddress?.get(entry.address)?.trim() || ''
                    const unused = isUnusedReceivingAddress(entry)
                    return (
                      <button
                        key={entry.address}
                        type={'button'}
                        onClick={() => {
                          setSelectedAddress(entry.address)
                          setDropdownOpen(false)
                        }}
                        className={`flex w-full flex-col gap-1 text-left ${POPOVER_OPTION} ${entry.address === targetAddress ? 'dash-block-accent-5' : ''}`}
                      >
                        <HighlightedIdentifier className={'min-w-0 text-xs! font-medium! break-all'}>
                          {entry.address}
                        </HighlightedIdentifier>
                        {(unused || entryLabel !== '') && (
                          <div className={'flex flex-wrap items-center gap-1.5'}>
                            {unused && (
                              <CustomBadge text={DISSOLVE_REGULAR_COPY.unusedBadge} variant={'accent'} size={'xs'} />
                            )}
                            {entryLabel !== '' && (
                              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                                {entryLabel}
                              </Text>
                            )}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {feeError != null && (
          <CopyableError message={feeError} />
        )}
        {netInvalid && (
          <CopyableError message={DISSOLVE_REGULAR_COPY.insufficientCollateral} />
        )}
        {actionError != null && (
          <CopyableError message={actionError} />
        )}

        <div className={'flex items-start gap-2 px-1 text-[0.6875rem] font-medium leading-[1.35] text-dash-primary-dark-blue/48 dark:text-white/48'}>
          <InfoCircleIcon size={13} color={'currentColor'} className={'mt-px shrink-0 opacity-75'} />
          <span>{DISSOLVE_REGULAR_COPY.feeNote}</span>
        </div>
      </div>

      <PasswordField
        id={passwordId}
        value={password}
        onChange={(value) => {
          setPasswordInvalid(false)
          setActionError(null)
          setPassword(value)
        }}
        onSubmit={submit}
        error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
        disabled={verifying}
        className={'mt-5'}
      />

      <ModalActions
        secondary={{ label: DISSOLVE_REGULAR_COPY.cancel, onClick: requestClose, disabled: verifying }}
        primary={{
          label: DISSOLVE_REGULAR_COPY.confirm,
          onClick: submit,
          disabled: !canSubmit,
          loading: verifying,
        }}
      />
    </>
  )

  return (
    <Modal
      open={open}
      onClose={phase === SignedActionPhase.Done ? finish : requestClose}
      title={DISSOLVE_REGULAR_COPY.title}
      description={phase === SignedActionPhase.Done ? undefined : DISSOLVE_REGULAR_COPY.description}
      size={ModalSize.Md}
      dismissible={!busy}
    >
      <div className={'phase-fade-in'} key={phase}>
        {body}
      </div>
    </Modal>
  )
}
