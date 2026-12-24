import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { API } from '@renderer/api'
import {
  Button,
  HighlightedIdentifier,
  Input,
  KeyIcon,
  LockIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import Spinner from '@renderer/components/ui/Spinner'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import {
  TREZOR_COPY,
  TREZOR_PASSPHRASE_MAX_BYTES,
  TREZOR_PIN_GRID,
  TREZOR_PIN_MAX,
} from '@renderer/constants/trezor'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { refreshTrezorPromptState, useTrezorPromptState } from '@renderer/hooks/useTrezorPrompt'
import type { TrezorPassphraseProblem } from '@renderer/types/Trezor'
import { getErrorMessage } from '@renderer/utils/error'

const textEncoder = new TextEncoder()

function checkPassphraseProblem(value: string): Exclude<TrezorPassphraseProblem, 'mismatch'> | null {
  const normalized = value.normalize('NFKD')
  if (normalized.includes('\0')) return 'nul'
  if (textEncoder.encode(normalized).length > TREZOR_PASSPHRASE_MAX_BYTES) return 'tooLong'
  return null
}

export default function TrezorPromptModal(): React.JSX.Element | null {
  const state = useTrezorPromptState()
  const [submitting, setSubmitting] = useState(false)

  const handleCancel = async (): Promise<void> => {
    try {
      await API.cancelTrezorRequest(state.promptId)
    } catch {
      // Ignore cancel errors when session has already closed.
    } finally {
      void refreshTrezorPromptState()
    }
  }

  if (!state.active || state.kind == null) return null

  const title = state.kind === 'pin'
    ? TREZOR_COPY.pinTitle
    : state.kind === 'passphrase' || state.kind === 'pair_passphrase'
      ? TREZOR_COPY.passphraseTitle
      : state.kind === 'pair_address'
        ? TREZOR_COPY.pairAddressTitle
        : state.kind === 'connecting'
          ? TREZOR_COPY.connectingTitle
          : TREZOR_COPY.confirmDeviceTitle

  return (
    <Modal
      open={state.active}
      onClose={() => { void handleCancel() }}
      title={title}
      size={ModalSize.Sm}
      dismissible={!submitting}
    >
      <div className="mt-4 flex flex-col gap-4">
        {state.deviceLabel && (
          <div className="flex items-center justify-between gap-2">
            <StatusPill tone={StatusPillTone.Accent}>{state.deviceLabel}</StatusPill>
            {state.kind === 'confirm_device' && (
              <div className="flex items-center gap-1.5 text-dash-brand dark:text-dash-mint">
                <Spinner size={12} className="text-current" />
                <Text size={12} weight="medium" color="brand" opacity={70}>
                  Waiting
                </Text>
              </div>
            )}
          </div>
        )}

        {state.kind === 'pin' && state.promptId != null && (
          <PinMatrixBody
            promptId={state.promptId}
            submitting={submitting}
            setSubmitting={setSubmitting}
            onCancel={() => { void handleCancel() }}
          />
        )}

        {(state.kind === 'passphrase' || state.kind === 'pair_passphrase') && state.promptId != null && (
          <PassphraseBody
            promptId={state.promptId}
            pairing={state.kind === 'pair_passphrase'}
            submitting={submitting}
            setSubmitting={setSubmitting}
            onCancel={() => { void handleCancel() }}
          />
        )}

        {state.kind === 'pair_address' && (
          <div className="flex flex-col gap-3">
            <Text size={12} weight="medium" color="brand" opacity={70}>
              {state.message ?? TREZOR_COPY.pairAddressSubtitle}
            </Text>
            {state.address && (
              <div className={`flex items-start justify-between gap-3 ${SURFACE_ROW}`}>
                <HighlightedIdentifier className="font-mono! text-xs! break-all">
                  {state.address}
                </HighlightedIdentifier>
                <CopyButton text={state.address} label="Copy address" className="shrink-0" />
              </div>
            )}
            <div className="flex items-center gap-2 rounded-2xl bg-dash-brand/8 px-3.5 py-2.5 text-dash-brand dark:bg-dash-mint/10 dark:text-dash-mint">
              <Spinner size={14} className="shrink-0 text-current" />
              <Text size={12} weight="medium" color="brand">
                {TREZOR_COPY.confirmOnTrezor}
              </Text>
            </div>
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              onClick={() => { void handleCancel() }}
              className="w-full rounded-xl normal-case!"
            >
              {TREZOR_COPY.cancel}
            </Button>
          </div>
        )}

        {(state.kind === 'connecting' || state.kind === 'confirm_device') && (
          <div className="flex flex-col gap-4">
            <div className={`flex items-center gap-3 ${SURFACE_ROW}`}>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
                {state.kind === 'connecting'
                  ? <Spinner size={16} className="text-current" />
                  : <KeyIcon size={16} color="currentColor" />}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <Text size={14} weight="extrabold" color="brand">
                  {state.kind === 'connecting' ? TREZOR_COPY.connectingTitle : TREZOR_COPY.confirmDeviceTitle}
                </Text>
                <Text size={12} weight="medium" color="brand" opacity={60}>
                  {state.message ?? (state.kind === 'connecting' ? TREZOR_COPY.connectingSubtitle : TREZOR_COPY.confirmDeviceSubtitle)}
                </Text>
              </div>
            </div>
            {state.address && (
              <div className={`flex flex-col gap-1 ${SURFACE_ROW}`}>
                <Text size={12} weight="medium" color="brand" opacity={50}>Address</Text>
                <HighlightedIdentifier className="font-mono! text-xs! break-all">
                  {state.address}
                </HighlightedIdentifier>
              </div>
            )}
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              onClick={() => { void handleCancel() }}
              className="w-full rounded-xl normal-case!"
            >
              {TREZOR_COPY.cancel}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function PinMatrixBody({
  promptId,
  submitting,
  setSubmitting,
  onCancel,
}: {
  promptId: string
  submitting: boolean
  setSubmitting: (next: boolean) => void
  onCancel: () => void
}): React.JSX.Element {
  const [positions, setPositions] = useState('')

  useEffect(() => {
    return () => setPositions('')
  }, [])

  const press = (pos: number): void => {
    if (positions.length >= TREZOR_PIN_MAX || submitting) return
    setPositions(prev => `${prev}${pos}`)
  }

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!positions || submitting) return
    const payload = positions
    setPositions('')
    setSubmitting(true)
    try {
      await API.submitTrezorPin(promptId, payload)
      await refreshTrezorPromptState()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(e) => { void handleSubmit(e) }} className="flex flex-col gap-3.5">
      <Text size={12} weight="medium" color="brand" opacity={60}>
        {TREZOR_COPY.pinSubtitle}
      </Text>

      <div className={`flex h-11 items-center justify-between gap-2 ${SURFACE_ROW}`}>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" aria-live="polite">
          {positions.length === 0 ? (
            <Text size={12} weight="medium" color="brand" opacity={40}>
              No digits entered
            </Text>
          ) : (
            Array.from({ length: positions.length }, (_, idx) => (
              <span
                key={idx}
                className="size-2.5 rounded-full bg-dash-brand dark:bg-dash-mint"
              />
            ))
          )}
        </div>
        {positions.length > 0 && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => setPositions(prev => prev.slice(0, -1))}
            className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-dash-brand/70 transition-colors hover:bg-dash-brand/10 hover:text-dash-brand dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
          >
            Backspace
          </button>
        )}
      </div>

      <div className="mx-auto grid w-full max-w-[14rem] grid-cols-3 gap-2.5" dir="ltr" role="group" aria-label={TREZOR_COPY.pinTitle}>
        {TREZOR_PIN_GRID.flatMap((row, rowIndex) =>
          row.map((position, colIndex) => (
            <button
              key={position}
              type="button"
              disabled={submitting || positions.length >= TREZOR_PIN_MAX}
              aria-label={`Row ${rowIndex + 1}, Column ${colIndex + 1}`}
              data-testid={`trezor-pin-${rowIndex + 1}-${colIndex + 1}`}
              onClick={() => press(position)}
              className="flex aspect-square cursor-pointer items-center justify-center rounded-2xl border border-dash-primary-dark-blue/12 bg-dash-primary-dark-blue/[0.04] transition-colors hover:border-dash-brand/40 hover:bg-dash-brand/10 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.05] dark:hover:border-dash-mint/50 dark:hover:bg-dash-mint/15"
            >
              <span className="size-3 rounded-full bg-dash-primary-dark-blue/45 dark:bg-white/55" />
            </button>
          )),
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <Button
          type="button"
          variant="solid"
          colorScheme="primary-light"
          size="compact"
          disabled={submitting}
          onClick={positions.length > 0 ? () => setPositions('') : onCancel}
          className="w-full rounded-xl normal-case!"
        >
          {positions.length > 0 ? TREZOR_COPY.pinClear : TREZOR_COPY.cancel}
        </Button>
        <Button
          type="submit"
          variant="solid"
          colorScheme="primary"
          size="compact"
          disabled={submitting || positions.length === 0}
          className="w-full rounded-xl normal-case!"
        >
          {submitting ? 'Submitting…' : TREZOR_COPY.pinSubmit}
        </Button>
      </div>
    </form>
  )
}

function PassphraseBody({
  promptId,
  pairing,
  submitting,
  setSubmitting,
  onCancel,
}: {
  promptId: string
  pairing: boolean
  submitting: boolean
  setSubmitting: (next: boolean) => void
  onCancel: () => void
}): React.JSX.Element {
  const fieldId = useId()
  const valueRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const [hasValue, setHasValue] = useState(false)
  const [byteCount, setByteCount] = useState(0)
  const [problem, setProblem] = useState<TrezorPassphraseProblem | null>(null)

  const wipeInputs = (): void => {
    if (valueRef.current) valueRef.current.value = ''
    if (confirmRef.current) confirmRef.current.value = ''
    setHasValue(false)
    setByteCount(0)
  }

  useEffect(() => {
    return () => {
      wipeInputs()
    }
  }, [])

  const submitValue = async (passphrase: string, confirmation?: string | null): Promise<void> => {
    setSubmitting(true)
    setProblem(null)
    try {
      await API.submitTrezorPassphrase(promptId, passphrase, confirmation)
      wipeInputs()
      await refreshTrezorPromptState()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault()
    if (submitting) return
    const raw = valueRef.current?.value ?? ''
    const check = checkPassphraseProblem(raw)
    if (check != null) {
      setProblem(check)
      return
    }
    if (pairing && raw.length > 0) {
      const confirmRaw = confirmRef.current?.value ?? ''
      if (raw.normalize('NFKD') !== confirmRaw.normalize('NFKD')) {
        setProblem('mismatch')
        return
      }
      void submitValue(raw, confirmRaw)
      return
    }
    void submitValue(raw, null)
  }

  const problemText = problem === 'mismatch'
    ? TREZOR_COPY.passphraseMismatch
    : problem === 'tooLong'
      ? TREZOR_COPY.passphraseTooLong
      : problem === 'nul'
        ? TREZOR_COPY.passphraseNul
        : null

  return (
    <form onSubmit={handleSubmit} autoComplete="off" className="flex flex-col gap-3">
      <Text size={12} weight="medium" color="brand" opacity={60}>
        {pairing ? TREZOR_COPY.passphrasePairSubtitle : TREZOR_COPY.passphraseSubtitle}
      </Text>

      <Alert
        tone={AlertTone.Warning}
        icon={<LockIcon size={14} color="currentColor" />}
        title={TREZOR_COPY.passphraseWarning}
      />

      <Button
        type="button"
        variant="solid"
        colorScheme="primary-light"
        size="compact"
        disabled={submitting || hasValue}
        onClick={() => { void submitValue('', null) }}
        className="w-full rounded-xl normal-case!"
      >
        {TREZOR_COPY.standardWallet}
      </Button>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={`${fieldId}-pass`}>
            <Text size={12} weight="medium" color="brand" opacity={50}>
              {TREZOR_COPY.passphraseLabel}
            </Text>
          </label>
          <Text size={12} weight="medium" color={byteCount > TREZOR_PASSPHRASE_MAX_BYTES ? 'red' : 'brand'} opacity={50} className="tabular-nums">
            {`${byteCount}/${TREZOR_PASSPHRASE_MAX_BYTES} B`}
          </Text>
        </div>
        <Input
          ref={valueRef}
          id={`${fieldId}-pass`}
          type="password"
          variant="filled"
          colorScheme="light"
          autoComplete="off"
          placeholder="Hidden wallet passphrase"
          disabled={submitting}
          onChange={(e) => {
            const next = e.target.value
            setHasValue(next.length > 0)
            setByteCount(textEncoder.encode(next.normalize('NFKD')).length)
            setProblem(checkPassphraseProblem(next))
          }}
          className="h-11 w-full rounded-xl bg-dash-primary-dark-blue/[0.04]! px-3.5 text-sm text-dash-primary-dark-blue! dark:bg-white/[0.06]! dark:text-white!"
        />
      </div>

      {pairing && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${fieldId}-confirm`}>
            <Text size={12} weight="medium" color="brand" opacity={50}>
              {TREZOR_COPY.passphraseConfirmLabel}
            </Text>
          </label>
          <Input
            ref={confirmRef}
            id={`${fieldId}-confirm`}
            type="password"
            variant="filled"
            colorScheme="light"
            autoComplete="off"
            placeholder="Repeat passphrase"
            disabled={submitting}
            onChange={() => {
              if (problem === 'mismatch') setProblem(null)
            }}
            className="h-11 w-full rounded-xl bg-dash-primary-dark-blue/[0.04]! px-3.5 text-sm text-dash-primary-dark-blue! dark:bg-white/[0.06]! dark:text-white!"
          />
        </div>
      )}

      {problemText && (
        <Text size={12} weight="medium" color="red">
          {problemText}
        </Text>
      )}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <Button
          type="button"
          variant="solid"
          colorScheme="primary-light"
          size="compact"
          disabled={submitting}
          onClick={() => {
            wipeInputs()
            onCancel()
          }}
          className="w-full rounded-xl normal-case!"
        >
          {TREZOR_COPY.cancel}
        </Button>
        <Button
          type="submit"
          variant="solid"
          colorScheme="primary"
          size="compact"
          disabled={submitting || !hasValue || problem === 'tooLong' || problem === 'nul'}
          className="w-full rounded-xl normal-case!"
        >
          {submitting ? 'Submitting…' : TREZOR_COPY.passphraseSubmit}
        </Button>
      </div>
    </form>
  )
}
