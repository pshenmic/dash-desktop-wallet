import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type {
  MasternodeKeyRotationPreviewDto,
  MasternodeRegistrarUpdateDto,
  MasternodeUpdateResult,
} from '@renderer/api/types'
import {
  CheckIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  Input,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { DASH_UNIT } from '@renderer/constants/balance'
import { KEY_ROTATION_COPY } from '@renderer/constants/masternodeEnhancements'
import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTER_WIZARD_PANEL_CLASSES } from '@renderer/constants/masternodeRegistration'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { KeyRotationModalProps } from '@renderer/types/MasternodeEnhancements'
import { isValidDashAddress, isValidDashChangeAddress } from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { isValidBlsPublicKey } from '@renderer/utils/masternodeActions'
import MasternodeFieldInput from './MasternodeFieldInput'

type KeyPick = 'keep' | 'wallet' | 'external'

export default function KeyRotationModal({
  walletId,
  node,
  open,
  onClose,
}: KeyRotationModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? undefined
  const [step, setStep] = useState<'edit' | 'review' | 'done'>('edit')
  const [operatorPick, setOperatorPick] = useState<KeyPick>('keep')
  const [operatorKey, setOperatorKey] = useState('')
  const [votingPick, setVotingPick] = useState<KeyPick>('keep')
  const [votingAddress, setVotingAddress] = useState('')
  const [payoutAddress, setPayoutAddress] = useState(node.payeeAddress ?? '')
  const [preview, setPreview] = useState<MasternodeKeyRotationPreviewDto | null>(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<MasternodeUpdateResult | null>(null)

  const resetKey = open ? node.proTxHash : null
  const [seenKey, setSeenKey] = useState<string | null>(resetKey)
  if (resetKey !== seenKey) {
    setSeenKey(resetKey)
    if (resetKey != null) {
      setStep('edit')
      setOperatorPick('keep')
      setOperatorKey('')
      setVotingPick('keep')
      setVotingAddress('')
      setPayoutAddress(node.payeeAddress ?? '')
      setPreview(null)
      setPassword('')
      setBusy(false)
      setError(null)
      setResult(null)
    }
  }

  const updateDto = useMemo<MasternodeRegistrarUpdateDto | null>(() => {
    const trimmedOp = operatorKey.trim()
    const trimmedVote = votingAddress.trim()
    const trimmedPay = payoutAddress.trim()
    if (operatorPick === 'external' && !isValidBlsPublicKey(trimmedOp)) return null
    if (votingPick === 'external' && !isValidDashChangeAddress(trimmedVote, network)) return null
    if (trimmedPay !== '' && !isValidDashAddress(trimmedPay, network)) return null
    return {
      operator: operatorPick === 'keep'
        ? { kind: 'keep' }
        : operatorPick === 'wallet'
          ? { kind: 'wallet' }
          : { kind: 'external', publicKey: trimmedOp.toLowerCase() },
      voting: votingPick === 'keep'
        ? { kind: 'keep' }
        : votingPick === 'wallet'
          ? { kind: 'wallet' }
          : { kind: 'external', address: trimmedVote },
      payoutAddress: trimmedPay !== '' && trimmedPay !== (node.payeeAddress ?? '') ? trimmedPay : null,
    }
  }, [operatorPick, operatorKey, votingPick, votingAddress, payoutAddress, network, node.payeeAddress])

  const handleReview = async (): Promise<void> => {
    if (!updateDto || busy) return
    setBusy(true)
    setError(null)
    try {
      const nextPreview = await API.previewMasternodeKeyRotation(walletId, node.proTxHash, updateDto)
      setPreview(nextPreview)
      setStep('review')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleBroadcast = async (): Promise<void> => {
    if (!updateDto || password.length === 0 || busy) return
    setBusy(true)
    setError(null)
    try {
      const outcome = await API.updateMasternodeRegistrar(walletId, node.proTxHash, updateDto, password)
      setResult(outcome)
      setStep('done')
      setPassword('')
      void refreshMasternodes(walletId)
      void refreshBalance(walletId)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleClose = (): void => {
    if (busy) return
    onClose()
  }

  const renderPicker = (
    value: KeyPick,
    onChange: (next: KeyPick) => void,
  ): React.JSX.Element => (
    <div className={REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedWrap}>
      {(['keep', 'wallet', 'external'] as const).map(option => (
        <button
          key={option}
          type={'button'}
          onClick={() => onChange(option)}
          className={value === option
            ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive
            : REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive}
        >
          {option === 'keep'
            ? KEY_ROTATION_COPY.keepOption
            : option === 'wallet'
              ? KEY_ROTATION_COPY.walletOption
              : KEY_ROTATION_COPY.externalOption}
        </button>
      ))}
    </div>
  )

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={KEY_ROTATION_COPY.title}
      description={KEY_ROTATION_COPY.description}
      size={ModalSize.Lg}
      dismissible={!busy}
    >
      {step === 'edit' && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <div className={'flex flex-col gap-1.5'}>
            <div className={'flex items-center justify-between gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {KEY_ROTATION_COPY.operatorLabel}
              </Text>
              {renderPicker(operatorPick, setOperatorPick)}
            </div>
            {operatorPick === 'external' && (
              <MasternodeFieldInput
                value={operatorKey}
                onChange={setOperatorKey}
                ariaLabel={KEY_ROTATION_COPY.operatorLabel}
                placeholder={'96-character hex BLS public key'}
                invalid={operatorKey.trim() !== '' && !isValidBlsPublicKey(operatorKey)}
                tabular
              />
            )}
            {operatorPick !== 'keep' && (
              <Alert
                tone={AlertTone.Warning}
                icon={<InfoCircleIcon size={14} />}
                title={KEY_ROTATION_COPY.poseBanTitle}
                description={KEY_ROTATION_COPY.poseBanDescription}
              />
            )}
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <div className={'flex items-center justify-between gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {KEY_ROTATION_COPY.votingLabel}
              </Text>
              {renderPicker(votingPick, setVotingPick)}
            </div>
            {votingPick === 'external' && (
              <MasternodeFieldInput
                value={votingAddress}
                onChange={setVotingAddress}
                ariaLabel={KEY_ROTATION_COPY.votingLabel}
                placeholder={'P2PKH voting address'}
                invalid={votingAddress.trim() !== '' && !isValidDashChangeAddress(votingAddress, network)}
              />
            )}
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {KEY_ROTATION_COPY.payoutLabel}
            </Text>
            <MasternodeFieldInput
              value={payoutAddress}
              onChange={setPayoutAddress}
              ariaLabel={KEY_ROTATION_COPY.payoutLabel}
              placeholder={'Dash Core payout address'}
              invalid={payoutAddress.trim() !== '' && !isValidDashAddress(payoutAddress, network)}
            />
          </div>

          {error != null && (
            <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={14} />} title={'Rotation failed'} description={error} />
          )}

          <ModalActions
            secondary={{ label: KEY_ROTATION_COPY.back, onClick: handleClose, disabled: busy }}
            primary={{
              label: busy ? KEY_ROTATION_COPY.previewLoading : KEY_ROTATION_COPY.reviewButton,
              onClick: () => { void handleReview() },
              disabled: updateDto == null,
              loading: busy,
            }}
          />
        </div>
      )}

      {step === 'review' && preview != null && (
        <div className={'mt-4 flex flex-col gap-3'}>
          {preview.causesPoseBan && (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={14} />}
              title={KEY_ROTATION_COPY.poseBanTitle}
              description={KEY_ROTATION_COPY.poseBanDescription}
            />
          )}

          {[
            {
              label: KEY_ROTATION_COPY.operatorLabel,
              changed: preview.operatorChanges,
              current: preview.currentOperatorPublicKey,
              next: preview.nextOperatorPublicKey,
            },
            {
              label: KEY_ROTATION_COPY.votingLabel,
              changed: preview.votingChanges,
              current: preview.currentVotingAddress,
              next: preview.nextVotingAddress,
            },
            {
              label: KEY_ROTATION_COPY.payoutLabel,
              changed: preview.payoutChanges,
              current: preview.currentPayoutAddress ?? '—',
              next: preview.nextPayoutAddress,
            },
          ].map(row => (
            <div key={row.label} className={`flex flex-col gap-2 ${SURFACE_ROW}`}>
              <div className={'flex items-center justify-between gap-2'}>
                <Text size={12} weight={'extrabold'} color={'brand'}>{row.label}</Text>
                <CustomBadge
                  variant={row.changed ? 'accent' : 'muted'}
                  size={'xs'}
                  text={row.changed ? KEY_ROTATION_COPY.changedBadge : KEY_ROTATION_COPY.unchangedBadge}
                />
              </div>
              <div className={'grid grid-cols-1 gap-2 sm:grid-cols-2'}>
                <div className={'flex min-w-0 flex-col gap-0.5'}>
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                    {KEY_ROTATION_COPY.currentColumn}
                  </Text>
                  <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all opacity-75'}>
                    {row.current}
                  </HighlightedIdentifier>
                </div>
                <div className={'flex min-w-0 flex-col gap-0.5'}>
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                    {KEY_ROTATION_COPY.nextColumn}
                  </Text>
                  <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all'}>
                    {row.next}
                  </HighlightedIdentifier>
                </div>
              </div>
            </div>
          ))}

          <div className={`flex items-center justify-between gap-3 ${REGISTER_WIZARD_PANEL_CLASSES.reviewCard}`}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {KEY_ROTATION_COPY.feeLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${davToDash(preview.feeDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {'Wallet password'}
            </Text>
            <Input
              type={'password'}
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError(null) }}
              placeholder={'Enter wallet password'}
              disabled={busy}
            />
          </div>

          {error != null && (
            <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={14} />} title={'Rotation failed'} description={error} />
          )}

          <ModalActions
            secondary={{ label: KEY_ROTATION_COPY.back, onClick: () => { setStep('edit'); setError(null) }, disabled: busy }}
            primary={{
              label: busy ? KEY_ROTATION_COPY.pendingLabel : KEY_ROTATION_COPY.confirmButton,
              onClick: () => { void handleBroadcast() },
              disabled: password.length === 0,
              loading: busy,
            }}
          />
        </div>
      )}

      {step === 'done' && result != null && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <Alert
            tone={AlertTone.Success}
            icon={<CheckIcon size={16} color={'currentColor'} />}
            title={KEY_ROTATION_COPY.doneHeadline}
            description={`${KEY_ROTATION_COPY.feeLabel}: ${davToDash(result.fee)} ${DASH_UNIT}`}
          />
          <div className={`flex items-center gap-2 ${SURFACE_ROW}`}>
            <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {KEY_ROTATION_COPY.txidLabel}
            </Text>
            <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
              {result.txid}
            </HighlightedIdentifier>
            <CopyButton text={result.txid} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
          </div>
          <ModalActions primary={{ label: 'Done', onClick: handleClose }} />
        </div>
      )}
    </Modal>
  )
}
