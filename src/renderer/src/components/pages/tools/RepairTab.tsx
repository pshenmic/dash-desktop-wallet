import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { AssetLockFundingState, RescanStart, RescanState } from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  ErrorIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import StatusPill from '@renderer/components/ui/StatusPill'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import {
  RESCAN_POLL_MS,
  SIGN_VERIFY_INPUT_CLASS,
  TOOLS_DIVIDER_CLASS,
  TOOLS_REPAIR_COPY,
} from '@renderer/constants/tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalActionTone } from '@renderer/enums/ModalActionTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { RepairConfirmKind, RepairOutcome, RepairTabProps, RescanMode } from '@renderer/types/Tools'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { estimateHeightFromDate, isValidTxid, parseRescanHeight, rescanPercent } from '@renderer/utils/tools'

const RESCAN_MODES: ReadonlyArray<{ value: RescanMode; label: string }> = [
  { value: 'birth', label: TOOLS_REPAIR_COPY.modeBirth },
  { value: 'date', label: TOOLS_REPAIR_COPY.modeDate },
  { value: 'height', label: TOOLS_REPAIR_COPY.modeHeight },
  { value: 'genesis', label: TOOLS_REPAIR_COPY.modeGenesis },
]

export default function RepairTab({ walletId }: RepairTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const tipHeight = status?.walletSync.tipHeight && status.walletSync.tipHeight > 0
    ? status.walletSync.tipHeight
    : null

  const [rescanState, setRescanState] = useState<RescanState | null>(null)
  const [rescanMode, setRescanMode] = useState<RescanMode>('birth')
  const [heightInput, setHeightInput] = useState('')
  const [dateInput, setDateInput] = useState('')
  const [abandonTxid, setAbandonTxid] = useState('')
  const [assetLock, setAssetLock] = useState<AssetLockFundingState | null>(null)
  const [confirmKind, setConfirmKind] = useState<RepairConfirmKind>(null)
  const [resumeOpen, setResumeOpen] = useState(false)
  const [resumePassword, setResumePassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<RepairOutcome | null>(null)

  const refreshState = useCallback(async () => {
    const [rescan, lock] = await Promise.all([
      API.getRescanState(walletId).catch(() => null),
      API.getAssetLockFundingState(walletId).catch(() => null),
    ])
    if (rescan) setRescanState(rescan)
    if (lock) setAssetLock(lock)
  }, [walletId])

  useEffect(() => {
    void refreshState()
  }, [refreshState])

  useEffect(() => {
    if (!rescanState?.active) return
    const timer = setInterval(() => {
      void refreshState()
    }, RESCAN_POLL_MS)
    return () => clearInterval(timer)
  }, [rescanState?.active, refreshState])

  const estimatedDateHeight = dateInput ? estimateHeightFromDate(dateInput, network, tipHeight) : null
  const percent = rescanState ? rescanPercent(rescanState) : null

  const handleStartRescan = async (): Promise<void> => {
    if (busy) return
    let start: RescanStart
    let displayHeight = 1
    if (rescanMode === 'birth') {
      start = { kind: 'birth' }
    } else if (rescanMode === 'genesis') {
      start = { kind: 'genesis' }
    } else if (rescanMode === 'date') {
      if (estimatedDateHeight == null) {
        setOutcome({ ok: false, text: TOOLS_REPAIR_COPY.invalidHeight })
        return
      }
      start = { kind: 'height', height: estimatedDateHeight }
      displayHeight = estimatedDateHeight
    } else {
      const parsed = parseRescanHeight(heightInput)
      if (parsed == null) {
        setOutcome({ ok: false, text: TOOLS_REPAIR_COPY.invalidHeight })
        return
      }
      start = { kind: 'height', height: parsed }
      displayHeight = parsed
    }

    setBusy(true)
    setOutcome(null)
    try {
      const next = await API.startWalletRescan(walletId, start)
      setRescanState(next)
      setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.rescanStarted.replace('{height}', displayHeight.toLocaleString()) })
    } catch (error) {
      setOutcome({ ok: false, text: getErrorMessage(error) || TOOLS_REPAIR_COPY.rescanFailed })
    } finally {
      setBusy(false)
    }
  }

  const handleCancelRescan = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      const next = await API.cancelWalletRescan(walletId)
      setRescanState(next)
      setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.rescanCancelled })
    } catch (error) {
      setOutcome({ ok: false, text: getErrorMessage(error) || TOOLS_REPAIR_COPY.actionFailed })
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmAction = async (): Promise<void> => {
    if (!confirmKind || busy) return
    setBusy(true)
    setOutcome(null)
    try {
      if (confirmKind === 'dropUnconfirmed') {
        const count = await API.dropUnconfirmedTransactions(walletId)
        setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.droppedResult.replace('{count}', String(count)) })
      } else if (confirmKind === 'abandonTx') {
        await API.abandonTransaction(walletId, abandonTxid.trim())
        setAbandonTxid('')
        setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.abandonedResult })
      } else if (confirmKind === 'resetSync') {
        await API.resetWalletSync(network)
        setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.resetResult })
      }
      setConfirmKind(null)
      await refreshState()
    } catch (error) {
      setOutcome({ ok: false, text: getErrorMessage(error) || TOOLS_REPAIR_COPY.actionFailed })
      setConfirmKind(null)
    } finally {
      setBusy(false)
    }
  }

  const handleResumeLock = async (): Promise<void> => {
    if (busy || !resumePassword) return
    setBusy(true)
    setOutcome(null)
    try {
      const next = await API.resumeAssetLockFunding(walletId, resumePassword)
      setAssetLock(next)
      setResumeOpen(false)
      setResumePassword('')
      setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.resumedResult })
    } catch (error) {
      setOutcome({ ok: false, text: getErrorMessage(error) || TOOLS_REPAIR_COPY.actionFailed })
    } finally {
      setBusy(false)
    }
  }

  const handleDismissLock = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setOutcome(null)
    try {
      const next = await API.dismissAssetLockFunding(walletId)
      setAssetLock(next)
      setOutcome({ ok: true, text: TOOLS_REPAIR_COPY.dismissedResult })
    } catch (error) {
      setOutcome({ ok: false, text: getErrorMessage(error) || TOOLS_REPAIR_COPY.actionFailed })
    } finally {
      setBusy(false)
    }
  }

  const hasStuckLock = assetLock != null && assetLock.phase !== 'idle' && assetLock.phase !== 'done'

  const confirmConfig = confirmKind === 'dropUnconfirmed'
    ? {
        title: TOOLS_REPAIR_COPY.dropConfirmTitle,
        body: TOOLS_REPAIR_COPY.dropConfirmBody,
        action: TOOLS_REPAIR_COPY.dropUnconfirmedAction,
        tone: ModalActionTone.Danger,
      }
    : confirmKind === 'abandonTx'
      ? {
          title: TOOLS_REPAIR_COPY.abandonConfirmTitle,
          body: TOOLS_REPAIR_COPY.abandonConfirmBody,
          action: TOOLS_REPAIR_COPY.abandonAction,
          tone: ModalActionTone.Danger,
        }
      : {
          title: TOOLS_REPAIR_COPY.resetConfirmTitle,
          body: TOOLS_REPAIR_COPY.resetConfirmBody,
          action: TOOLS_REPAIR_COPY.resetAction,
          tone: ModalActionTone.Danger,
        }

  return (
    <div className={'flex flex-col gap-4'}>
      {outcome && (
        <Alert
          tone={outcome.ok ? AlertTone.Success : AlertTone.Error}
          icon={outcome.ok ? <CheckIcon size={16} color={'currentColor'} /> : <ErrorIcon size={16} color={'currentColor'} />}
          title={outcome.text}
          actions={(
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary-light'}
              onClick={() => setOutcome(null)}
              className={'rounded-lg normal-case!'}
            >
              {TOOLS_REPAIR_COPY.dismissOutcome}
            </Button>
          )}
        />
      )}

      <div className={`flex flex-col gap-4 ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'}>{TOOLS_REPAIR_COPY.rescanTitle}</Text>

        {rescanState?.active ? (
          <div className={'flex flex-col gap-3'}>
            <div className={'flex items-center justify-between gap-3 text-xs tabular-nums dash-text-default'}>
              <span>{TOOLS_REPAIR_COPY.rescanning}</span>
              <span>
                {rescanState.currentHeight?.toLocaleString() ?? '—'} / {rescanState.targetHeight?.toLocaleString() ?? '—'}
                {percent != null ? ` (${percent}%)` : ''}
              </span>
            </div>
            <div className={'h-2 w-full overflow-hidden rounded-full bg-dash-primary-dark-blue/10 dark:bg-white/10'}>
              <div
                className={'h-full rounded-full bg-dash-brand transition-all duration-300 dark:bg-dash-mint'}
                style={{ width: `${percent ?? 8}%` }}
              />
            </div>
            <div>
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary-light'}
                disabled={busy}
                onClick={() => void handleCancelRescan()}
                className={'rounded-xl normal-case!'}
              >
                {TOOLS_REPAIR_COPY.cancelRescan}
              </Button>
            </div>
          </div>
        ) : (
          <div className={'flex flex-col gap-3'}>
            <div className={'grid grid-cols-2 gap-2 sm:grid-cols-4'}>
              {RESCAN_MODES.map(mode => {
                const active = rescanMode === mode.value
                return (
                  <button
                    key={mode.value}
                    type={'button'}
                    onClick={() => setRescanMode(mode.value)}
                    className={`flex h-11 cursor-pointer items-center justify-center rounded-2xl border px-3 text-sm font-medium transition-colors ${
                      active
                        ? 'border-dash-brand bg-dash-brand/10 text-dash-brand dark:border-dash-mint dark:bg-dash-mint/12 dark:text-dash-mint'
                        : 'border-dash-primary-dark-blue/12 text-dash-primary-dark-blue/70 hover:border-dash-primary-dark-blue/25 dark:border-white/12 dark:text-white/70 dark:hover:border-white/25'
                    }`}
                  >
                    {mode.label}
                  </button>
                )
              })}
            </div>

            {rescanMode === 'height' && (
              <input
                type={'text'}
                inputMode={'numeric'}
                value={heightInput}
                onChange={(e) => setHeightInput(e.target.value)}
                placeholder={TOOLS_REPAIR_COPY.heightPlaceholder}
                className={SIGN_VERIFY_INPUT_CLASS}
              />
            )}

            {rescanMode === 'date' && (
              <div className={'flex flex-col gap-1.5'}>
                <input
                  type={'date'}
                  value={dateInput}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setDateInput(e.target.value)}
                  className={SIGN_VERIFY_INPUT_CLASS}
                />
                {estimatedDateHeight != null && (
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {TOOLS_REPAIR_COPY.estimatedBlock.replace('{height}', estimatedDateHeight.toLocaleString())}
                  </Text>
                )}
              </div>
            )}

            <div>
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary'}
                disabled={busy || (rescanMode === 'height' && heightInput.trim() === '') || (rescanMode === 'date' && !dateInput)}
                onClick={() => void handleStartRescan()}
                className={'rounded-xl normal-case!'}
              >
                {TOOLS_REPAIR_COPY.rescanStart}
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className={`flex flex-col ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'} className={'mb-2'}>
          {TOOLS_REPAIR_COPY.actionsTitle}
        </Text>

        <div className={'flex items-center justify-between gap-4 py-3'}>
          <div className={'flex flex-col gap-0.5'}>
            <Text size={14} weight={'medium'} color={'brand'}>{TOOLS_REPAIR_COPY.dropUnconfirmedTitle}</Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{TOOLS_REPAIR_COPY.dropUnconfirmedLabel}</Text>
          </div>
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'lightBlue-mint'}
            disabled={busy}
            onClick={() => setConfirmKind('dropUnconfirmed')}
            className={'shrink-0 rounded-xl normal-case!'}
          >
            {TOOLS_REPAIR_COPY.dropUnconfirmedAction}
          </Button>
        </div>

        <div className={TOOLS_DIVIDER_CLASS} />

        <div className={'flex flex-col items-stretch gap-2 py-3'}>
          <Text size={14} weight={'medium'} color={'brand'} className={'text-left'}>{TOOLS_REPAIR_COPY.abandonTitle}</Text>
          <div className={'flex flex-row items-center gap-3'}>
            <input
              type={'text'}
              value={abandonTxid}
              onChange={(e) => setAbandonTxid(e.target.value)}
              placeholder={TOOLS_REPAIR_COPY.abandonPlaceholder}
              className={`${SIGN_VERIFY_INPUT_CLASS} min-w-0 flex-1`}
            />
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'lightBlue-mint'}
              disabled={busy || !isValidTxid(abandonTxid)}
              onClick={() => setConfirmKind('abandonTx')}
              className={'shrink-0 rounded-xl normal-case!'}
            >
              {TOOLS_REPAIR_COPY.abandonAction}
            </Button>
          </div>
        </div>

        <div className={TOOLS_DIVIDER_CLASS} />

        <div className={'flex items-center justify-between gap-4 py-3'}>
          <div className={'flex flex-col gap-0.5'}>
            <Text size={14} weight={'medium'} color={'brand'}>{TOOLS_REPAIR_COPY.resetTitle}</Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{TOOLS_REPAIR_COPY.resetLabel}</Text>
          </div>
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'red-strong'}
            disabled={busy}
            onClick={() => setConfirmKind('resetSync')}
            className={'shrink-0 rounded-xl normal-case!'}
          >
            {TOOLS_REPAIR_COPY.resetAction}
          </Button>
        </div>
      </div>

      <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'}>{TOOLS_REPAIR_COPY.assetLocksTitle}</Text>

        {!hasStuckLock ? (
          <div className={'flex items-center gap-2 text-sm text-dash-primary-dark-blue/50 dark:text-white/50'}>
            <InfoCircleIcon size={14} color={'currentColor'} />
            <span>{TOOLS_REPAIR_COPY.noStuckLocks}</span>
          </div>
        ) : (
          <div className={'flex flex-col gap-3'}>
            <div className={'flex flex-wrap items-center justify-between gap-3'}>
              <StatusPill tone={assetLock.phase === 'error' ? StatusPillTone.Danger : StatusPillTone.Warning}>
                {assetLock.phase}
              </StatusPill>
              {assetLock.amountDuffs != null && (
                <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {davToDash(assetLock.amountDuffs)} DASH
                </Text>
              )}
            </div>
            {assetLock.txid && (
              <div className={'flex items-center gap-2'}>
                <HighlightedIdentifier className={'font-mono text-xs break-all'}>
                  {assetLock.txid}
                </HighlightedIdentifier>
                <CopyButton text={assetLock.txid} label={'Copy funding ID'} className={'shrink-0'} />
              </div>
            )}
            <div className={'flex items-center gap-2'}>
              {assetLock.phase === 'resumable' && (
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary'}
                  disabled={busy}
                  onClick={() => setResumeOpen(true)}
                  className={'rounded-xl normal-case!'}
                >
                  {TOOLS_REPAIR_COPY.resumeLock}
                </Button>
              )}
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary-light'}
                disabled={busy}
                onClick={() => void handleDismissLock()}
                className={'rounded-xl normal-case!'}
              >
                {TOOLS_REPAIR_COPY.dismissLock}
              </Button>
            </div>
          </div>
        )}
      </div>

      {confirmKind && (
        <Modal
          open
          onClose={() => { if (!busy) setConfirmKind(null) }}
          title={confirmConfig.title}
          description={confirmConfig.body}
          size={ModalSize.Sm}
        >
          <ModalActions
            tone={confirmConfig.tone}
            secondary={{ label: TOOLS_REPAIR_COPY.confirmCancel, onClick: () => setConfirmKind(null), disabled: busy }}
            primary={{ label: confirmConfig.action, onClick: () => void handleConfirmAction(), loading: busy }}
          />
        </Modal>
      )}

      {resumeOpen && (
        <Modal
          open
          onClose={() => { if (!busy) setResumeOpen(false) }}
          title={TOOLS_REPAIR_COPY.resumeModalTitle}
          description={TOOLS_REPAIR_COPY.resumeModalBody}
          size={ModalSize.Sm}
        >
          <div className={'mt-4'}>
            <PasswordField
              id={'repair-resume-password'}
              label={TOOLS_REPAIR_COPY.passwordLabel}
              value={resumePassword}
              onChange={setResumePassword}
              onSubmit={() => { if (resumePassword && !busy) void handleResumeLock() }}
              disabled={busy}
            />
          </div>
          <ModalActions
            secondary={{ label: TOOLS_REPAIR_COPY.confirmCancel, onClick: () => setResumeOpen(false), disabled: busy }}
            primary={{ label: TOOLS_REPAIR_COPY.resumeLock, onClick: () => void handleResumeLock(), disabled: !resumePassword, loading: busy }}
          />
        </Modal>
      )}
    </div>
  )
}
