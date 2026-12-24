import { useCallback, useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { API } from '@renderer/api'
import {
  BroadcastedIcon,
  Button,
  CheckIcon,
  DocumentIcon,
  ErrorIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  LockIcon,
  SignIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import { PSBT_COPY, PSBT_ROLE_LABELS, PSBT_STATUS_LABELS, PSBT_TEXTAREA_CLASS } from '@renderer/constants/psbt'
import { CHIP_ACTION, ICON_CHIP, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { LoadedPsbtState, PsbtActionBanner, PsbtTabProps } from '@renderer/types/Psbt'
import { davToDash } from '@renderer/utils/balance'
import {
  formatFeeRatePerByte,
  formatPsbtError,
  getSessionPsbtBroadcast,
  psbtBroadcastNotice,
  psbtInputBadge,
  psbtStatusNotice,
  psbtStatusTone,
  setSessionPsbtBroadcast,
  suggestedPsbtFilename,
} from '@renderer/utils/psbt'
import { consumePsbtPrefill } from '@renderer/utils/psbtPrefill'
import { TREZOR_COPY } from '@renderer/constants/trezor'
import { useActiveHardwareWallet, withTrezorPromptPolling } from '@renderer/hooks/useTrezorPrompt'

const BANNER_TONES: Record<PsbtActionBanner['tone'], AlertTone> = {
  success: AlertTone.Success,
  warning: AlertTone.Warning,
  error: AlertTone.Error,
  info: AlertTone.Info,
}

export default function PsbtTab({ walletId }: PsbtTabProps): React.JSX.Element {
  const formId = useId()
  const { isHardware } = useActiveHardwareWallet(walletId)
  const [pasteInput, setPasteInput] = useState('')
  const [loaded, setLoaded] = useState<LoadedPsbtState | null>(null)
  const [loading, setLoading] = useState(false)
  const [busyAction, setBusyAction] = useState<'sign' | 'combine' | 'finalize' | 'broadcast' | 'save' | null>(null)
  const [banner, setBanner] = useState<PsbtActionBanner | null>(null)
  const [dragging, setDragging] = useState(false)

  const [signOpen, setSignOpen] = useState(false)
  const [signPassword, setSignPassword] = useState('')
  const [signError, setSignError] = useState<string | null>(null)

  const [combineOpen, setCombineOpen] = useState(false)
  const [combineInput, setCombineInput] = useState('')
  const [combineError, setCombineError] = useState<string | null>(null)

  const [broadcastOpen, setBroadcastOpen] = useState(false)

  const reqIdRef = useRef(0)

  const decodeInput = useCallback(async (input: string | Uint8Array, notice?: string): Promise<void> => {
    const reqId = ++reqIdRef.current
    setLoading(true)
    setBanner(null)
    try {
      const result = await API.decodePsbt(walletId, input)
      if (reqId !== reqIdRef.current) return
      setLoaded({
        psbtBase64: result.psbtBase64,
        psbtHex: result.psbtHex,
        psbtBytes: result.psbtBytes,
        analysis: result.analysis,
        rawTxHex: result.analysis.finalizedHex,
        finalizedTxid: result.analysis.finalizedTxid,
      })
      if (notice != null) {
        setBanner({ tone: 'success', text: notice })
      }
    } catch (error) {
      if (reqId !== reqIdRef.current) return
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.loadFailedError) })
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false)
      }
    }
  }, [walletId])

  useEffect(() => {
    const prefill = consumePsbtPrefill()
    if (prefill == null) return
    if (typeof prefill.input === 'string') {
      setPasteInput(prefill.input)
    }
    void decodeInput(prefill.input, prefill.notice)
  }, [decodeInput])

  const handleOpenFile = async (): Promise<void> => {
    if (loading || busyAction != null) return
    try {
      const file = await API.openPsbtFile()
      if (file == null) return
      await decodeInput(file.bytes)
    } catch (error) {
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.invalidFileError) })
    }
  }

  const handleDrop = async (event: DragEvent<HTMLElement>): Promise<void> => {
    event.preventDefault()
    setDragging(false)
    if (loading || busyAction != null) return
    const file = event.dataTransfer.files?.[0]
    if (file == null) return
    try {
      const buffer = await file.arrayBuffer()
      await decodeInput(new Uint8Array(buffer))
    } catch (error) {
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.invalidFileError) })
    }
  }

  const handleDecodePaste = (): void => {
    if (loading || busyAction != null || pasteInput.trim() === '') return
    void decodeInput(pasteInput)
  }

  const handleClose = (): void => {
    reqIdRef.current += 1
    setLoaded(null)
    setBanner(null)
    setPasteInput('')
    setSignOpen(false)
    setCombineOpen(false)
    setBroadcastOpen(false)
  }

  const handleSignOnTrezor = async (): Promise<void> => {
    if (loaded == null || walletId == null || busyAction != null) return
    setBusyAction('sign')
    setBanner(null)
    try {
      const signed = await withTrezorPromptPolling(() => API.signTrezorTransaction(walletId, loaded.psbtBytes))
      const decoded = await API.decodePsbt(walletId, signed.psbtBytes)
      setLoaded({
        psbtBase64: decoded.psbtBase64,
        psbtHex: decoded.psbtHex,
        psbtBytes: decoded.psbtBytes,
        analysis: decoded.analysis,
        rawTxHex: signed.rawTxHex,
        finalizedTxid: signed.txid,
      })
      setBanner({ tone: 'success', text: PSBT_COPY.signedComplete })
    } catch (error) {
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.loadFailedError) })
    } finally {
      setBusyAction(null)
    }
  }

  const handleSign = async (): Promise<void> => {
    if (loaded == null || walletId == null || signPassword === '' || busyAction != null) return
    setBusyAction('sign')
    setSignError(null)
    try {
      const result = await API.signPsbt(walletId, loaded.psbtBytes, signPassword)
      setLoaded({
        psbtBase64: result.psbtBase64,
        psbtHex: result.psbtHex,
        psbtBytes: result.psbtBytes,
        analysis: result.analysis,
        rawTxHex: result.analysis.finalizedHex,
        finalizedTxid: result.analysis.finalizedTxid,
      })
      setSignOpen(false)
      setSignPassword('')
      if (result.complete) {
        setBanner({ tone: 'success', text: PSBT_COPY.signedComplete })
      } else if (result.signedCount > 0) {
        setBanner({ tone: 'success', text: PSBT_COPY.signedPartial(result.signedCount) })
      } else {
        setBanner({ tone: 'info', text: PSBT_COPY.signedNone })
      }
    } catch (error) {
      setSignError(formatPsbtError(error, PSBT_COPY.loadFailedError))
    } finally {
      setBusyAction(null)
    }
  }

  const handleCombineFile = async (): Promise<void> => {
    if (busyAction != null) return
    try {
      const file = await API.openPsbtFile()
      if (file == null) return
      setCombineError(null)
      await executeCombine(file.bytes)
    } catch (error) {
      setCombineError(formatPsbtError(error, PSBT_COPY.invalidFileError))
    }
  }

  const executeCombine = async (other: string | Uint8Array): Promise<void> => {
    if (loaded == null || busyAction != null) return
    setBusyAction('combine')
    setCombineError(null)
    try {
      const result = await API.combinePsbts(walletId, [loaded.psbtBytes, other])
      setLoaded({
        psbtBase64: result.psbtBase64,
        psbtHex: result.psbtHex,
        psbtBytes: result.psbtBytes,
        analysis: result.analysis,
        rawTxHex: result.analysis.finalizedHex,
        finalizedTxid: result.analysis.finalizedTxid,
      })
      setCombineOpen(false)
      setCombineInput('')
      setBanner({ tone: 'success', text: PSBT_COPY.combinedSuccess })
    } catch (error) {
      setCombineError(formatPsbtError(error, PSBT_COPY.combineFailedError))
    } finally {
      setBusyAction(null)
    }
  }

  const handleFinalize = async (): Promise<void> => {
    if (loaded == null || busyAction != null) return
    setBusyAction('finalize')
    setBanner(null)
    try {
      const result = await API.finalizePsbt(walletId, loaded.psbtBytes)
      setLoaded({
        psbtBase64: result.psbtBase64,
        psbtHex: result.psbtHex,
        psbtBytes: result.psbtBytes,
        analysis: result.analysis,
        rawTxHex: result.rawTxHex,
        finalizedTxid: result.txid,
      })
      setBanner({
        tone: result.complete ? 'success' : 'warning',
        text: result.complete ? PSBT_COPY.finalizedComplete : PSBT_COPY.finalizedIncomplete,
      })
    } catch (error) {
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.finalizeFailedError) })
    } finally {
      setBusyAction(null)
    }
  }

  const handleBroadcast = async (): Promise<void> => {
    if (loaded == null || walletId == null || busyAction != null) return
    const unsignedTxid = loaded.analysis.unsignedTxid
    setSessionPsbtBroadcast(unsignedTxid, { kind: 'pending' })
    setBusyAction('broadcast')
    setBanner(null)
    try {
      const result = await API.broadcastPsbt(walletId, loaded.psbtBytes)
      setSessionPsbtBroadcast(unsignedTxid, {
        kind: 'sent',
        txid: result.txid,
        peersAcked: result.peersAcked,
      })
      setBroadcastOpen(false)
      setBanner({ tone: 'success', text: PSBT_COPY.broadcastSuccess(result.peersAcked) })
      setLoaded(prev => (prev == null ? null : { ...prev, finalizedTxid: result.txid }))
    } catch (error) {
      const msg = formatPsbtError(error, PSBT_COPY.broadcastFailedError)
      if (/no peers|not connected|rejected|fee rate|not fully signed/i.test(msg)) {
        setSessionPsbtBroadcast(unsignedTxid, null)
      } else {
        setSessionPsbtBroadcast(unsignedTxid, { kind: 'unknown' })
      }
      setBroadcastOpen(false)
      setBanner({ tone: 'error', text: msg })
    } finally {
      setBusyAction(null)
    }
  }

  const handleSave = async (): Promise<void> => {
    if (loaded == null || busyAction != null) return
    setBusyAction('save')
    try {
      const saved = await API.savePsbtFile(loaded.psbtBytes, suggestedPsbtFilename(loaded.analysis))
      if (saved) {
        setBanner({ tone: 'success', text: PSBT_COPY.savedSuccess })
      }
    } catch (error) {
      setBanner({ tone: 'error', text: formatPsbtError(error, PSBT_COPY.invalidFileError) })
    } finally {
      setBusyAction(null)
    }
  }

  const renderBannerIcon = (tone: PsbtActionBanner['tone']): React.JSX.Element => {
    if (tone === 'success') return <CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />
    if (tone === 'error') return <ErrorIcon size={16} color={'currentColor'} />
    return <InfoCircleIcon size={16} color={'currentColor'} />
  }

  if (loaded == null) {
    return (
      <div className={'flex flex-col gap-4'}>
        <section
          aria-label={PSBT_COPY.loadTitle}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { void handleDrop(event) }}
          className={`flex flex-col gap-4 transition-colors ${SURFACE_SECTION} ${
            dragging ? 'ring-2 ring-dash-brand dark:ring-dash-mint' : ''
          }`}
        >
          <div className={'flex items-center justify-between gap-3'}>
            <div className={'flex items-center gap-3'}>
              <div className={ICON_CHIP}>
                <DocumentIcon size={14} color={'currentColor'} />
              </div>
              <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
                {PSBT_COPY.loadTitle}
              </Text>
            </div>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              disabled={loading}
              onClick={() => { void handleOpenFile() }}
              className={'rounded-xl normal-case!'}
            >
              {PSBT_COPY.openFile}
            </Button>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              handleDecodePaste()
            }}
            className={'flex flex-col gap-3'}
          >
            <div className={'flex flex-col gap-1.5'}>
              <label htmlFor={`${formId}-input`}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {dragging ? PSBT_COPY.dropHint : PSBT_COPY.pasteLabel}
                </Text>
              </label>
              <textarea
                id={`${formId}-input`}
                rows={5}
                value={pasteInput}
                onChange={(event) => {
                  setPasteInput(event.target.value)
                  if (banner != null) setBanner(null)
                }}
                spellCheck={false}
                autoComplete={'off'}
                autoCorrect={'off'}
                autoCapitalize={'off'}
                placeholder={PSBT_COPY.pastePlaceholder}
                disabled={loading}
                className={PSBT_TEXTAREA_CLASS}
              />
            </div>

            <div className={'flex flex-wrap items-center gap-2'}>
              <Button
                type={'submit'}
                variant={'solid'}
                colorScheme={'primary'}
                size={'compact'}
                disabled={loading || pasteInput.trim() === ''}
                className={'gap-2 rounded-xl normal-case!'}
              >
                {loading && <Spinner size={14} className={'text-current'} />}
                {loading ? PSBT_COPY.loadingButton : PSBT_COPY.loadButton}
              </Button>
            </div>
          </form>

          {banner != null && (
            <Alert
              tone={BANNER_TONES[banner.tone]}
              icon={renderBannerIcon(banner.tone)}
              title={banner.text}
            />
          )}
        </section>
      </div>
    )
  }

  const { analysis } = loaded
  const broadcastEntry = getSessionPsbtBroadcast(analysis.unsignedTxid)
  const statusNotice = psbtStatusNotice(analysis)
  const broadcastNotice = psbtBroadcastNotice(broadcastEntry)
  const busy = loading || busyAction != null
  const canSign = !busy && walletId != null && analysis.signability === 'canSign' && analysis.status === 'needsSignatures'
  const canFinalize = !busy && analysis.inputs.some(inp => !inp.signed && inp.partialSigCount > 0)
  const canBroadcast = !busy && walletId != null && broadcastEntry == null && analysis.status === 'complete'

  return (
    <div className={'flex flex-col gap-4'}>
      <section aria-label={PSBT_COPY.summaryTitle} className={`flex flex-col gap-4 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-3'}>
          <div className={'flex items-center gap-3'}>
            <div className={ICON_CHIP}>
              <DocumentIcon size={14} color={'currentColor'} />
            </div>
            <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
              {PSBT_COPY.summaryTitle}
            </Text>
            <StatusPill tone={psbtStatusTone(analysis.status)}>
              {PSBT_STATUS_LABELS[analysis.status]}
            </StatusPill>
          </div>
          <Button
            type={'button'}
            variant={'solid'}
            colorScheme={'primary-light'}
            size={'compact'}
            disabled={busy}
            onClick={handleClose}
            className={'rounded-xl normal-case!'}
          >
            {PSBT_COPY.closeButton}
          </Button>
        </div>

        <div className={`flex items-start justify-between gap-3 ${SURFACE_ROW}`}>
          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {PSBT_COPY.unsignedTxidLabel}
            </Text>
            <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
              {analysis.unsignedTxid}
            </HighlightedIdentifier>
          </div>
          <CopyButton text={analysis.unsignedTxid} label={PSBT_COPY.copyTxid} className={'shrink-0'} />
        </div>

        <div className={'h-px bg-dash-primary-dark-blue/10 dark:bg-white/10'} />

        <div className={'grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2'}>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.totalInputsLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {analysis.totalInputDuffs != null ? `${davToDash(analysis.totalInputDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.totalOutputsLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${davToDash(analysis.totalOutputDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.feeLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {analysis.feeDuffs != null ? `${davToDash(analysis.feeDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.feeRateLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {formatFeeRatePerByte(analysis.feeRateDuffsPerKb)}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.outflowLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {analysis.walletOutflowDuffs != null ? `${davToDash(analysis.walletOutflowDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.unsignedCountLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${analysis.unsignedInputCount} / ${analysis.inputs.length}`}
            </Text>
          </div>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.sizeLabel}</Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${analysis.estimatedSizeBytes} B`}
            </Text>
          </div>
        </div>

        <div className={'h-px bg-dash-primary-dark-blue/10 dark:bg-white/10'} />

        <div className={'flex flex-wrap items-center gap-2'}>
          <Button
            type={'button'}
            variant={'solid'}
            colorScheme={'primary'}
            size={'compact'}
            disabled={!canSign}
            onClick={() => {
              if (isHardware) {
                void handleSignOnTrezor()
                return
              }
              setSignError(null)
              setSignPassword('')
              setSignOpen(true)
            }}
            className={'gap-1.5 rounded-xl normal-case!'}
          >
            <SignIcon size={14} color={'currentColor'} />
            {busyAction === 'sign'
              ? (isHardware ? TREZOR_COPY.signingOnTrezor : PSBT_COPY.signingButton)
              : (isHardware ? TREZOR_COPY.signOnTrezor : PSBT_COPY.signButton)}
          </Button>
          <Button
            type={'button'}
            variant={'solid'}
            colorScheme={'primary-light'}
            size={'compact'}
            disabled={busy}
            onClick={() => {
              setCombineError(null)
              setCombineInput('')
              setCombineOpen(true)
            }}
            className={'rounded-xl normal-case!'}
          >
            {PSBT_COPY.combineButton}
          </Button>
          <Button
            type={'button'}
            variant={'solid'}
            colorScheme={'primary-light'}
            size={'compact'}
            disabled={!canFinalize}
            onClick={() => { void handleFinalize() }}
            className={'gap-1.5 rounded-xl normal-case!'}
          >
            {busyAction === 'finalize' && <Spinner size={14} className={'text-current'} />}
            {busyAction === 'finalize' ? PSBT_COPY.finalizingButton : PSBT_COPY.finalizeButton}
          </Button>
          <Button
            type={'button'}
            variant={'solid'}
            colorScheme={'primary'}
            size={'compact'}
            disabled={!canBroadcast}
            onClick={() => setBroadcastOpen(true)}
            className={'gap-1.5 rounded-xl normal-case!'}
          >
            <BroadcastedIcon size={14} color={'currentColor'} />
            {busyAction === 'broadcast' ? PSBT_COPY.broadcastingButton : PSBT_COPY.broadcastButton}
          </Button>

          <div className={'flex flex-wrap items-center gap-2 sm:ml-auto'}>
            <CopyButton text={loaded.psbtBase64} label={PSBT_COPY.copyBase64} className={`${CHIP_ACTION} px-3! py-2!`} />
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              disabled={busy}
              onClick={() => { void handleSave() }}
              className={'rounded-xl normal-case!'}
            >
              {PSBT_COPY.saveButton}
            </Button>
          </div>
        </div>

        {banner != null && (
          <Alert
            tone={BANNER_TONES[banner.tone]}
            icon={renderBannerIcon(banner.tone)}
            title={banner.text}
          />
        )}
        {banner == null && broadcastNotice != null && (
          <Alert
            tone={broadcastEntry?.kind === 'sent' ? AlertTone.Success : AlertTone.Info}
            icon={renderBannerIcon(broadcastEntry?.kind === 'sent' ? 'success' : 'info')}
            title={broadcastNotice}
          />
        )}
        {banner == null && broadcastNotice == null && statusNotice != null && (
          <Alert
            tone={analysis.status === 'missingInputInfo' || analysis.signability === 'specialTransaction' ? AlertTone.Warning : AlertTone.Info}
            icon={renderBannerIcon(analysis.status === 'missingInputInfo' || analysis.signability === 'specialTransaction' ? 'warning' : 'info')}
            title={statusNotice}
          />
        )}
      </section>

      <section aria-label={PSBT_COPY.inputsTitle} className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <div className={'flex items-center gap-2'}>
          <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
            {PSBT_COPY.inputsTitle}
          </Text>
          <StatusPill tone={StatusPillTone.Inactive}>{String(analysis.inputs.length)}</StatusPill>
        </div>

        <div className={'flex flex-col gap-2'}>
          {analysis.inputs.map((input) => {
            const badge = psbtInputBadge(input)
            return (
              <div key={`${input.txid}:${input.vout}:${input.index}`} className={`flex flex-col gap-2.5 ${SURFACE_ROW}`}>
                <div className={'flex flex-wrap items-center justify-between gap-2'}>
                  <div className={'flex flex-wrap items-center gap-2'}>
                    <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {`#${input.index}`}
                    </Text>
                    <StatusPill tone={badge.tone}>{badge.label}</StatusPill>
                    <StatusPill tone={input.isMine ? StatusPillTone.Accent : StatusPillTone.Inactive}>
                      {PSBT_ROLE_LABELS[input.keyRole]}
                    </StatusPill>
                    {input.isLocked && (
                      <StatusPill tone={StatusPillTone.Warning}>
                        <LockIcon size={12} color={'currentColor'} />
                        {PSBT_COPY.lockedInputBadge}
                      </StatusPill>
                    )}
                  </div>
                  <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                    {input.valueDuffs != null ? `${davToDash(input.valueDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
                  </Text>
                </div>

                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />

                <div className={'grid grid-cols-1 gap-2'}>
                  <div className={'flex flex-col gap-0.5'}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.outpointLabel}</Text>
                    <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                      {`${input.txid}:${input.vout}`}
                    </HighlightedIdentifier>
                  </div>
                  {input.address != null && (
                    <div className={'flex flex-col gap-0.5'}>
                      <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.addressLabel}</Text>
                      <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                        {input.address}
                      </HighlightedIdentifier>
                    </div>
                  )}
                  {input.bip32Paths.length > 0 && (
                    <div className={'flex flex-col gap-0.5'}>
                      <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.pathLabel}</Text>
                      <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                        {input.bip32Paths.join(', ')}
                      </HighlightedIdentifier>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section aria-label={PSBT_COPY.outputsTitle} className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <div className={'flex items-center gap-2'}>
          <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
            {PSBT_COPY.outputsTitle}
          </Text>
          <StatusPill tone={StatusPillTone.Inactive}>{String(analysis.outputs.length)}</StatusPill>
        </div>

        <div className={'flex flex-col gap-2'}>
          {analysis.outputs.map((output) => (
            <div key={output.index} className={`flex flex-col gap-2.5 ${SURFACE_ROW}`}>
              <div className={'flex flex-wrap items-center justify-between gap-2'}>
                <div className={'flex flex-wrap items-center gap-2'}>
                  <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                    {`#${output.index}`}
                  </Text>
                  <StatusPill tone={output.isMine ? StatusPillTone.Accent : StatusPillTone.Inactive}>
                    {output.isChange ? PSBT_COPY.changeBadge : output.isMine ? PSBT_COPY.ownBadge : PSBT_COPY.externalBadge}
                  </StatusPill>
                </div>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {`${davToDash(output.valueDuffs)} ${DASH_UNIT}`}
                </Text>
              </div>

              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />

              <div className={'flex flex-col gap-0.5'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {output.address != null ? PSBT_COPY.addressLabel : PSBT_COPY.unknownAddress}
                </Text>
                <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                  {output.address ?? output.scriptHex}
                </HighlightedIdentifier>
              </div>
            </div>
          ))}
        </div>
      </section>

      {loaded.rawTxHex != null && (
        <section aria-label={PSBT_COPY.rawTxTitle} className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
          <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
            {PSBT_COPY.rawTxTitle}
          </Text>

          {loaded.finalizedTxid != null && (
            <div className={`flex items-start justify-between gap-3 ${SURFACE_ROW}`}>
              <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.finalizedTxidLabel}</Text>
                <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                  {loaded.finalizedTxid}
                </HighlightedIdentifier>
              </div>
              <CopyButton text={loaded.finalizedTxid} label={PSBT_COPY.copyTxid} className={'shrink-0'} />
            </div>
          )}

          <div className={`flex items-start justify-between gap-3 ${SURFACE_ROW}`}>
            <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.rawTxHexLabel}</Text>
              <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                {loaded.rawTxHex}
              </HighlightedIdentifier>
            </div>
            <CopyButton text={loaded.rawTxHex} label={PSBT_COPY.copyRawTx} className={'shrink-0'} />
          </div>
        </section>
      )}

      <Modal
        open={signOpen}
        onClose={() => { if (busyAction !== 'sign') setSignOpen(false) }}
        title={PSBT_COPY.signModalTitle}
        size={ModalSize.Sm}
        dismissible={busyAction !== 'sign'}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <PasswordField
            id={`${formId}-sign-password`}
            label={PSBT_COPY.signModalPasswordLabel}
            value={signPassword}
            onChange={(value) => {
              setSignPassword(value)
              setSignError(null)
            }}
            onSubmit={() => { void handleSign() }}
            disabled={busyAction === 'sign'}
            error={signError}
          />
          <ModalActions
            secondary={{
              label: PSBT_COPY.cancel,
              onClick: () => setSignOpen(false),
              disabled: busyAction === 'sign',
            }}
            primary={{
              label: busyAction === 'sign' ? PSBT_COPY.signingButton : PSBT_COPY.signModalConfirm,
              onClick: () => { void handleSign() },
              disabled: signPassword === '',
              loading: busyAction === 'sign',
            }}
          />
        </div>
      </Modal>

      <Modal
        open={combineOpen}
        onClose={() => { if (busyAction !== 'combine') setCombineOpen(false) }}
        title={PSBT_COPY.combineModalTitle}
        size={ModalSize.Md}
        dismissible={busyAction !== 'combine'}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <div className={'flex items-center justify-end'}>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              disabled={busyAction === 'combine'}
              onClick={() => { void handleCombineFile() }}
              className={'rounded-xl normal-case!'}
            >
              {PSBT_COPY.combineModalOpenFile}
            </Button>
          </div>
          <textarea
            rows={4}
            value={combineInput}
            onChange={(event) => {
              setCombineInput(event.target.value)
              setCombineError(null)
            }}
            spellCheck={false}
            autoComplete={'off'}
            placeholder={PSBT_COPY.combineModalPlaceholder}
            disabled={busyAction === 'combine'}
            className={PSBT_TEXTAREA_CLASS}
          />
          {combineError != null && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color={'currentColor'} />}
              title={combineError}
            />
          )}
          <ModalActions
            secondary={{
              label: PSBT_COPY.cancel,
              onClick: () => setCombineOpen(false),
              disabled: busyAction === 'combine',
            }}
            primary={{
              label: PSBT_COPY.combineModalConfirm,
              onClick: () => { void executeCombine(combineInput) },
              disabled: combineInput.trim() === '',
              loading: busyAction === 'combine',
            }}
          />
        </div>
      </Modal>

      <Modal
        open={broadcastOpen}
        onClose={() => { if (busyAction !== 'broadcast') setBroadcastOpen(false) }}
        title={PSBT_COPY.broadcastModalTitle}
        size={ModalSize.Sm}
        dismissible={busyAction !== 'broadcast'}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <div className={`flex flex-col gap-2 ${SURFACE_ROW}`}>
            <div className={'flex items-baseline justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.feeLabel}</Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {analysis.feeDuffs != null ? `${davToDash(analysis.feeDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
              </Text>
            </div>
            <div className={'flex items-baseline justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{PSBT_COPY.outflowLabel}</Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {analysis.walletOutflowDuffs != null ? `${davToDash(analysis.walletOutflowDuffs)} ${DASH_UNIT}` : PSBT_COPY.unknownValue}
              </Text>
            </div>
            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
            <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
              {analysis.unsignedTxid}
            </HighlightedIdentifier>
          </div>
          <ModalActions
            secondary={{
              label: PSBT_COPY.cancel,
              onClick: () => setBroadcastOpen(false),
              disabled: busyAction === 'broadcast',
            }}
            primary={{
              label: busyAction === 'broadcast' ? PSBT_COPY.broadcastingButton : PSBT_COPY.broadcastModalConfirm,
              onClick: () => { void handleBroadcast() },
              loading: busyAction === 'broadcast',
            }}
          />
        </div>
      </Modal>
    </div>
  )
}
