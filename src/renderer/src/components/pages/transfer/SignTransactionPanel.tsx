import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { ImportedMasternodeKeyDto, ListedUtxo } from '@renderer/api/types'
import {
  Button,
  ChevronIcon,
  HighlightedIdentifier,
  SuccessIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyableError from '@renderer/components/ui/CopyableError'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import HashField from '@renderer/components/ui/HashField'
import PasswordField from '@renderer/components/ui/PasswordField'
import SearchField from '@renderer/components/ui/SearchField'
import Spinner from '@renderer/components/ui/Spinner'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import { DASH_UNIT } from '@renderer/constants/balance'
import { SIGNING_KEY_ROLE_LABELS, SIGN_TRANSACTION_COPY } from '@renderer/constants/signTransaction'
import {
  CHIP_ACTION,
  POPOVER,
  POPOVER_OPTION,
  SURFACE_PANEL,
  SURFACE_ROW,
} from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useAdresses } from '@renderer/hooks/useAdresses'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import type { CustomBadgeVariant } from '@renderer/types/CustomBadge'
import type {
  DecodedOutputScriptKind,
  SignTransactionPanelProps,
  SignedTransactionResult,
  SigningKeyOption,
  SigningKeyRole,
} from '@renderer/types/SignTransaction'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { walletAddressLabels } from '@renderer/utils/ownRecipients'
import {
  buildSigningKeyOptions,
  collectSelectedInputAssignments,
  decodeRawTransaction,
  filterSigningKeys,
  formatSelectedToSignCount,
  formatSignButtonLabel,
  formatSignedInputIndices,
  formatSigningCompleteness,
  isSameSigningKey,
  matchUtxoForInput,
  resolveEffectiveInputKeyAssignments,
  signSelectedTransactionInputs,
  signingKeyId,
} from '@renderer/utils/signTransaction'

const ROLE_BADGE_VARIANTS: Record<SigningKeyRole, CustomBadgeVariant> = {
  wallet: 'default',
  owner: 'accent',
  voting: 'accent',
}

const OUTPUT_SCRIPT_BADGE_VARIANTS: Record<DecodedOutputScriptKind, CustomBadgeVariant> = {
  p2pkh: 'default',
  p2sh: 'default',
  sharedCollateral: 'accent',
  opReturn: 'muted',
  other: 'muted',
}

function SigningKeyBadges({
  signingKey,
  addressLabel,
}: {
  signingKey: SigningKeyOption
  addressLabel?: string
}): React.JSX.Element {
  return (
    <span className="flex shrink-0 flex-wrap items-center gap-1">
      <CustomBadge
        variant={ROLE_BADGE_VARIANTS[signingKey.role]}
        text={SIGNING_KEY_ROLE_LABELS[signingKey.role]}
      />
      {signingKey.kind === 'imported' && (
        <CustomBadge variant="muted" text={SIGN_TRANSACTION_COPY.importedBadge} />
      )}
      {addressLabel && (
        <CustomBadge variant="accent" text={addressLabel} />
      )}
    </span>
  )
}

function SigningKeySelect({
  inputIndex,
  value,
  signingKeys,
  labelsByAddress,
  disabled,
  onChange,
}: {
  inputIndex: number
  value: SigningKeyOption | null
  signingKeys: ReadonlyArray<SigningKeyOption>
  labelsByAddress: ReadonlyMap<string, string>
  disabled: boolean
  onChange: (next: SigningKeyOption | null) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close)

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  const filteredKeys = useMemo(
    () => filterSigningKeys(signingKeys, query, labelsByAddress),
    [signingKeys, query, labelsByAddress],
  )

  const selectedLabel = value != null ? labelsByAddress.get(value.address)?.trim() : undefined

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${SIGN_TRANSACTION_COPY.signingKeyLabel} #${inputIndex}`}
        onClick={() => setOpen(prev => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-dash-primary-dark-blue/12 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] px-3.5 py-2 text-left transition-colors hover:border-dash-primary-dark-blue/25 dark:hover:border-white/25 disabled:cursor-default disabled:opacity-60 cursor-pointer"
      >
        {value == null ? (
          <Text size={12} weight="medium" color="brand" opacity={60}>
            {SIGN_TRANSACTION_COPY.skipOptionLabel}
          </Text>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <SigningKeyBadges signingKey={value} addressLabel={selectedLabel} />
            <HighlightedIdentifier className="min-w-0 flex-1 text-xs! font-medium!">
              {value.address}
            </HighlightedIdentifier>
          </div>
        )}
        <ChevronIcon
          size={12}
          color="currentColor"
          className={`dash-text-default shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={`${SIGN_TRANSACTION_COPY.signingKeyLabel} #${inputIndex}`}
          className={`absolute left-0 right-0 top-[calc(100%+.375rem)] z-30 flex flex-col gap-1.5 ${POPOVER}`}
        >
          <div className="p-1">
            <SearchField
              ref={searchRef}
              value={query}
              onChange={setQuery}
              placeholder={SIGN_TRANSACTION_COPY.searchKeysPlaceholder}
              ariaLabel={SIGN_TRANSACTION_COPY.searchKeysAriaLabel}
            />
          </div>

          <div className="flex max-h-60 flex-col gap-1 overflow-y-auto scrollbar-custom">
            <button
              type="button"
              role="option"
              aria-selected={value == null}
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
              className={`flex w-full items-center justify-between gap-2 text-left ${POPOVER_OPTION} ${value == null ? 'dash-block-accent-5' : ''}`}
            >
              <Text size={12} weight="medium" color="brand" opacity={70}>
                {SIGN_TRANSACTION_COPY.skipOptionLabel}
              </Text>
            </button>

            {signingKeys.length === 0 ? (
              <div className="px-[.625rem] py-2">
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  {SIGN_TRANSACTION_COPY.noKeysAvailable}
                </Text>
              </div>
            ) : filteredKeys.length === 0 ? (
              <div className="px-[.625rem] py-2">
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  {SIGN_TRANSACTION_COPY.noMatchingKeys}
                </Text>
              </div>
            ) : (
              filteredKeys.map((key) => {
                const selected = isSameSigningKey(value, key)
                const addressLabel = labelsByAddress.get(key.address)?.trim()
                return (
                  <button
                    key={signingKeyId(key)}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(key)
                      setOpen(false)
                    }}
                    className={`flex w-full flex-col gap-1 text-left ${POPOVER_OPTION} ${selected ? 'dash-block-accent-5' : ''}`}
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <SigningKeyBadges signingKey={key} addressLabel={addressLabel} />
                      <HighlightedIdentifier className="min-w-0 flex-1 text-xs! font-medium!">
                        {key.address}
                      </HighlightedIdentifier>
                    </div>
                    {key.path && (
                      <Text size={10} weight="medium" color="brand" opacity={50} className="font-mono">
                        {key.path}
                      </Text>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function SignTransactionPanel({
  walletId,
  network,
}: SignTransactionPanelProps): React.JSX.Element {
  const { status } = useAuth()
  const walletDataRevision = status?.walletDataRevision ?? 0
  const txHexId = useId()
  const passwordId = useId()
  const [txHex, setTxHex] = useState('')
  const [importedKeys, setImportedKeys] = useState<ImportedMasternodeKeyDto[]>([])
  const [utxos, setUtxos] = useState<ListedUtxo[]>([])
  const [keysLoading, setKeysLoading] = useState(false)
  const [keysError, setKeysError] = useState<string | null>(null)
  const [utxosError, setUtxosError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [manualOverrides, setManualOverrides] = useState<Record<number, SigningKeyOption | null>>({})
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [signError, setSignError] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)
  const [signedResult, setSignedResult] = useState<SignedTransactionResult | null>(null)
  const [copiedSignedHex, setCopiedSignedHex] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const { receiving, change } = useAdresses(walletId ?? undefined)
  const { allRequests: receiveRequests } = useReceiveRequests(walletId ?? undefined)
  const labelsByAddress = useMemo(
    () => walletAddressLabels(receiveRequests, receiving, change),
    [receiveRequests, receiving, change],
  )
  const signingKeys = useMemo(
    () => buildSigningKeyOptions(receiving, change, importedKeys),
    [receiving, change, importedKeys],
  )

  useEffect(() => () => clearTimeout(copiedTimerRef.current), [])

  useEffect(() => {
    setManualOverrides({})
    setPassword('')
    setPasswordError(null)
    setSignError(null)
    setSignedResult(null)
  }, [walletId])

  useEffect(() => {
    if (!walletId) {
      setImportedKeys([])
      setUtxos([])
      setKeysLoading(false)
      setKeysError(null)
      setUtxosError(null)
      return
    }

    let cancelled = false
    setKeysLoading(true)
    setKeysError(null)
    setUtxosError(null)

    void Promise.allSettled([
      API.getImportedMasternodeKeys(walletId),
      API.getUtxos(walletId),
    ]).then(([importedOutcome, utxosOutcome]) => {
      if (cancelled) return
      if (importedOutcome.status === 'fulfilled') {
        setImportedKeys(importedOutcome.value)
        setKeysError(null)
      } else {
        setImportedKeys([])
        setKeysError(`${SIGN_TRANSACTION_COPY.keysLoadErrorPrefix}: ${getErrorMessage(importedOutcome.reason)}`)
      }
      if (utxosOutcome.status === 'fulfilled') {
        setUtxos(utxosOutcome.value)
        setUtxosError(null)
      } else {
        setUtxos([])
        setUtxosError(`Could not load wallet UTXOs: ${getErrorMessage(utxosOutcome.reason)}`)
      }
    }).finally(() => {
      if (!cancelled) setKeysLoading(false)
    })

    return () => { cancelled = true }
  }, [walletId, reloadNonce, walletDataRevision])

  const decodedResult = useMemo(
    () => decodeRawTransaction(txHex, network),
    [txHex, network],
  )
  const decoded = decodedResult.transaction
  const decodeError = decodedResult.error

  const effectiveAssignments = useMemo(() => {
    if (decoded == null) return {}
    return resolveEffectiveInputKeyAssignments(
      decoded.inputs,
      utxos,
      signingKeys,
      manualOverrides,
    )
  }, [decoded, utxos, signingKeys, manualOverrides])

  const selectedAssignments = useMemo(() => {
    if (decoded == null) return []
    return collectSelectedInputAssignments(decoded.inputs, effectiveAssignments)
  }, [decoded, effectiveAssignments])

  const updateTxHex = (nextHex: string): void => {
    setTxHex(nextHex)
    setManualOverrides({})
    setSignError(null)
    setPasswordError(null)
    setSignedResult(null)
  }

  const handlePaste = async (): Promise<void> => {
    if (signing) return
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim() !== '') {
        updateTxHex(text)
      }
    } catch {
      // Clipboard permission may be unavailable outside user-granted contexts
    }
  }

  const handleReset = (): void => {
    if (signing) return
    setTxHex('')
    setManualOverrides({})
    setPassword('')
    setPasswordError(null)
    setSignError(null)
    setSignedResult(null)
    setCopiedSignedHex(false)
  }

  const handleContinueSigning = (): void => {
    if (signedResult == null || signing) return
    setTxHex(signedResult.signedHex)
    setManualOverrides({})
    setPassword('')
    setPasswordError(null)
    setSignError(null)
    setSignedResult(null)
    setCopiedSignedHex(false)
  }

  const handleCopySignedHex = (): void => {
    if (signedResult == null) return
    navigator.clipboard.writeText(signedResult.signedHex).catch(() => {})
    setCopiedSignedHex(true)
    clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = setTimeout(() => setCopiedSignedHex(false), 1500)
  }

  const canSubmit = !signing
    && walletId != null
    && decoded != null
    && selectedAssignments.length > 0
    && password.length > 0

  const handleSign = async (): Promise<void> => {
    if (!canSubmit || !walletId || decoded == null) return
    setSigning(true)
    setPasswordError(null)
    setSignError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        setPasswordError(INVALID_WALLET_PASSWORD_MESSAGE)
        return
      }
      const result = await signSelectedTransactionInputs({
        initialHex: decoded.hex,
        assignments: selectedAssignments,
        network,
        signTransaction: (currentHex, inputs) =>
          API.signTransaction(walletId, currentHex, inputs, password),
      })
      setPassword('')
      setSignedResult(result)
    } catch (error) {
      setSignError(getErrorMessage(error))
    } finally {
      setSigning(false)
    }
  }

  if (signedResult != null) {
    const completenessText = formatSigningCompleteness(
      signedResult.signedCount,
      signedResult.totalInputs,
    )
    return (
      <div className={`mx-auto flex w-full max-w-170 flex-col gap-4 ${SURFACE_PANEL}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {signedResult.allInputsSigned ? (
              <SuccessIcon size={36} className="shrink-0" />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-dash-orange/10 text-dash-orange">
                <ExclamationIcon size={18} color="currentColor" />
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              <Text size={16} weight="extrabold" color="brand">
                {signedResult.allInputsSigned
                  ? SIGN_TRANSACTION_COPY.signedHeadlineAll
                  : SIGN_TRANSACTION_COPY.signedHeadlinePartial}
              </Text>
              <Text size={12} weight="medium" color="brand" opacity={60}>
                {completenessText}
              </Text>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className={CHIP_ACTION}
          >
            {SIGN_TRANSACTION_COPY.resetButton}
          </button>
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_ROW}`}>
          <div className="flex items-center gap-2">
            <Text size={12} weight="medium" color="brand" opacity={50}>
              {SIGN_TRANSACTION_COPY.signedInputsLabel}
            </Text>
            <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
              {formatSignedInputIndices(signedResult.signedInputIndices)}
            </Text>
          </div>
          <CustomBadge
            variant={signedResult.allInputsSigned ? 'accent' : 'warning'}
            text={completenessText}
          />
        </div>

        <HashField
          label={SIGN_TRANSACTION_COPY.signedHexLabel}
          hash={signedResult.signedHex}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            colorScheme="lightBlue-mint"
            size="md"
            onClick={handleCopySignedHex}
            className="rounded-[.9375rem] normal-case"
          >
            {copiedSignedHex
              ? SIGN_TRANSACTION_COPY.copiedSignedHex
              : SIGN_TRANSACTION_COPY.copySignedHex}
          </Button>
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="md"
            onClick={handleContinueSigning}
            className="rounded-[.9375rem] normal-case"
          >
            {SIGN_TRANSACTION_COPY.continueSigning}
          </Button>
        </div>
      </div>
    )
  }

  if (decoded == null) {
    return (
      <div className={`mx-auto flex w-full max-w-170 flex-col gap-2.5 ${SURFACE_PANEL}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={txHexId}>
            <Text size={14} weight="medium" color="brand" opacity={50}>
              {SIGN_TRANSACTION_COPY.rawHexSectionTitle}
            </Text>
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={signing}
              onClick={() => { void handlePaste() }}
              className={CHIP_ACTION}
            >
              {SIGN_TRANSACTION_COPY.pasteButton}
            </button>
            {txHex !== '' && (
              <button
                type="button"
                disabled={signing}
                onClick={handleReset}
                className={CHIP_ACTION}
              >
                {SIGN_TRANSACTION_COPY.clearButton}
              </button>
            )}
          </div>
        </div>

        <textarea
          id={txHexId}
          rows={5}
          value={txHex}
          onChange={event => updateTxHex(event.target.value)}
          placeholder={SIGN_TRANSACTION_COPY.rawHexPlaceholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={signing}
          className={`dash-block rounded-2xl px-4 py-3.5 min-h-[8rem] w-full resize-y font-mono text-xs leading-relaxed dash-text-default outline-none border border-transparent focus:border-dash-brand dark:focus:border-dash-mint placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40 ${decodeError != null ? FIELD_INVALID : ''}`}
        />

        {decodeError != null && <CopyableError message={decodeError} />}
      </div>
    )
  }

  return (
    <div className="mt-1 grid w-full min-w-0 grid-cols-1 items-start gap-3 pb-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-6">
      <div className="flex min-w-0 flex-col gap-3">
        <div className={`flex flex-col gap-2.5 ${SURFACE_PANEL}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={txHexId}>
              <Text size={14} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.rawHexSectionTitle}
              </Text>
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={signing}
                onClick={() => { void handlePaste() }}
                className={CHIP_ACTION}
              >
                {SIGN_TRANSACTION_COPY.pasteButton}
              </button>
              {txHex !== '' && (
                <button
                  type="button"
                  disabled={signing}
                  onClick={handleReset}
                  className={CHIP_ACTION}
                >
                  {SIGN_TRANSACTION_COPY.clearButton}
                </button>
              )}
            </div>
          </div>

          <textarea
            id={txHexId}
            rows={3}
            value={txHex}
            onChange={event => updateTxHex(event.target.value)}
            placeholder={SIGN_TRANSACTION_COPY.rawHexPlaceholder}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={signing}
            className="dash-block rounded-2xl px-4 py-3 w-full resize-y font-mono text-xs leading-relaxed dash-text-default outline-none border border-transparent focus:border-dash-brand dark:focus:border-dash-mint placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40"
          />
        </div>

        <section className={`flex flex-col gap-3 ${SURFACE_PANEL}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Text size={14} weight="medium" color="brand">
                {SIGN_TRANSACTION_COPY.inputsTitle}
              </Text>
              <CustomBadge variant="muted" text={String(decoded.inputs.length)} size="xs" />
            </div>
            {keysLoading && (
              <div className="flex items-center gap-1.5" role="status">
                <Spinner size={14} className="dash-text-primary" />
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  {SIGN_TRANSACTION_COPY.loadingWalletKeys}
                </Text>
              </div>
            )}
          </div>

          {keysError != null && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CopyableError message={keysError} />
              <button
                type="button"
                onClick={() => setReloadNonce(n => n + 1)}
                className={CHIP_ACTION}
              >
                {SIGN_TRANSACTION_COPY.retryButton}
              </button>
            </div>
          )}

          {utxosError != null && (
            <Alert
              tone={AlertTone.Warning}
              icon={<ExclamationIcon size={16} color="currentColor" />}
              title={utxosError}
              actions={(
                <button
                  type="button"
                  onClick={() => setReloadNonce(n => n + 1)}
                  className={CHIP_ACTION}
                >
                  {SIGN_TRANSACTION_COPY.retryButton}
                </button>
              )}
            />
          )}

          {decoded.inputs.length === 0 ? (
            <div className={SURFACE_ROW}>
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.noInputs}
              </Text>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {decoded.inputs.map((input) => {
                const matchedUtxo = matchUtxoForInput(input, utxos)
                const utxoLabel = matchedUtxo != null
                  ? labelsByAddress.get(matchedUtxo.address)?.trim()
                  : undefined
                const signerLabel = input.recoveredSignerAddress != null
                  ? labelsByAddress.get(input.recoveredSignerAddress)?.trim()
                  : undefined
                const assignedKey = effectiveAssignments[input.index] ?? null
                const outpoint = `${input.txId}:${input.vOut}`

                return (
                  <div key={input.index} className="flex flex-col gap-2.5 rounded-2xl dash-block px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Text size={14} weight="extrabold" color="brand" className="tabular-nums">
                          {`#${input.index}`}
                        </Text>
                        <CustomBadge
                          variant={input.isSigned ? 'accent' : 'muted'}
                          text={input.isSigned ? SIGN_TRANSACTION_COPY.signedBadge : SIGN_TRANSACTION_COPY.unsignedBadge}
                        />
                        {matchedUtxo?.isLocked && (
                          <CustomBadge
                            variant="warning"
                            text={SIGN_TRANSACTION_COPY.lockedUtxoBadge}
                          />
                        )}
                      </div>
                      {matchedUtxo != null && (
                        <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                          {`${davToDash(matchedUtxo.satoshis)} ${DASH_UNIT}`}
                        </Text>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <Text size={10} weight="medium" color="brand" opacity={50}>
                        {SIGN_TRANSACTION_COPY.outpointLabel}
                      </Text>
                      <div className="flex min-w-0 items-center gap-1.5">
                        <HighlightedIdentifier className="min-w-0 flex-1 text-xs!">
                          {outpoint}
                        </HighlightedIdentifier>
                        <CopyButton text={outpoint} className="shrink-0" />
                      </div>
                    </div>

                    {matchedUtxo != null && (
                      <div className="flex flex-col gap-1">
                        <Text size={10} weight="medium" color="brand" opacity={50}>
                          {SIGN_TRANSACTION_COPY.utxoAddressLabel}
                        </Text>
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <HighlightedIdentifier className="min-w-0 text-xs! font-medium!">
                            {matchedUtxo.address}
                          </HighlightedIdentifier>
                          {utxoLabel && <CustomBadge variant="accent" text={utxoLabel} />}
                        </div>
                      </div>
                    )}

                    {input.isSigned && input.recoveredSignerAddress != null && (
                      <div className="flex flex-col gap-1">
                        <Text size={10} weight="medium" color="brand" opacity={50}>
                          {SIGN_TRANSACTION_COPY.signedByLabel}
                        </Text>
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <HighlightedIdentifier className="min-w-0 text-xs! font-medium!">
                            {input.recoveredSignerAddress}
                          </HighlightedIdentifier>
                          {signerLabel && <CustomBadge variant="accent" text={signerLabel} />}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5 pt-0.5">
                      <Text size={10} weight="medium" color="brand" opacity={50}>
                        {SIGN_TRANSACTION_COPY.signingKeyLabel}
                      </Text>
                      <SigningKeySelect
                        inputIndex={input.index}
                        value={assignedKey}
                        signingKeys={signingKeys}
                        labelsByAddress={labelsByAddress}
                        disabled={signing}
                        onChange={(nextKey) => {
                          setSignError(null)
                          setManualOverrides(prev => ({
                            ...prev,
                            [input.index]: nextKey,
                          }))
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className={`flex flex-col gap-3 ${SURFACE_PANEL}`}>
          <div className="flex items-center gap-2">
            <Text size={14} weight="medium" color="brand">
              {SIGN_TRANSACTION_COPY.outputsTitle}
            </Text>
            <CustomBadge variant="muted" text={String(decoded.outputs.length)} size="xs" />
          </div>

          {decoded.outputs.length === 0 ? (
            <div className={SURFACE_ROW}>
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.noOutputs}
              </Text>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {decoded.outputs.map((output) => {
                const fallbackLabel = output.scriptKind === 'sharedCollateral'
                  ? SIGN_TRANSACTION_COPY.sharedCollateralFallback
                  : output.scriptKind === 'opReturn'
                    ? SIGN_TRANSACTION_COPY.opReturnFallback
                    : SIGN_TRANSACTION_COPY.otherScriptFallback
                return (
                  <div
                    key={output.index}
                    className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_ROW}`}
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <Text size={12} weight="medium" color="brand" opacity={50} className="shrink-0 tabular-nums">
                        {`#${output.index}`}
                      </Text>
                      <CustomBadge
                        variant={OUTPUT_SCRIPT_BADGE_VARIANTS[output.scriptKind]}
                        text={output.scriptLabel}
                        className="shrink-0"
                      />
                      {output.address != null ? (
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <HighlightedIdentifier className="min-w-0 text-xs! font-medium!">
                            {output.address}
                          </HighlightedIdentifier>
                          <CopyButton text={output.address} className="shrink-0" />
                        </div>
                      ) : (
                        <Text size={12} weight="medium" color="brand" opacity={60}>
                          {fallbackLabel}
                        </Text>
                      )}
                    </div>
                    <Text size={12} weight="extrabold" color="brand" className="shrink-0 tabular-nums">
                      {`${davToDash(output.satoshis)} ${DASH_UNIT}`}
                    </Text>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <aside className={`xl:sticky xl:top-0 flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
        <div className="flex min-w-0 flex-col gap-2.5 rounded-[.875rem] dash-block px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <Text size={14} weight="medium" color="brand">
              {SIGN_TRANSACTION_COPY.transactionDetailsTitle}
            </Text>
            <CustomBadge variant="accent" text={decoded.typeLabel} />
          </div>

          <div className="flex flex-col gap-1">
            <Text size={10} weight="medium" color="brand" opacity={50}>
              {SIGN_TRANSACTION_COPY.txidLabel}
            </Text>
            <div className="flex min-w-0 items-center gap-1.5">
              <HighlightedIdentifier className="min-w-0 flex-1 text-xs! font-medium!">
                {decoded.txid}
              </HighlightedIdentifier>
              <CopyButton
                text={decoded.txid}
                label={SIGN_TRANSACTION_COPY.copyTxidLabel}
                className="shrink-0"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-baseline justify-between gap-3">
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.versionLabel}
              </Text>
              <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                {String(decoded.version)}
              </Text>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.inputsCountLabel}
              </Text>
              <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                {String(decoded.inputs.length)}
              </Text>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.outputsCountLabel}
              </Text>
              <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                {String(decoded.outputs.length)}
              </Text>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <Text size={12} weight="medium" color="brand" opacity={50}>
                {SIGN_TRANSACTION_COPY.selectedToSignLabel}
              </Text>
              <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                {formatSelectedToSignCount(selectedAssignments.length, decoded.inputs.length)}
              </Text>
            </div>
          </div>
        </div>

        <PasswordField
          id={passwordId}
          label={SIGN_TRANSACTION_COPY.authorizeTitle}
          value={password}
          onChange={(value) => {
            setPasswordError(null)
            setSignError(null)
            setPassword(value)
          }}
          onSubmit={() => { void handleSign() }}
          error={passwordError}
          disabled={signing}
          autoFocus={false}
        />

        {signError && <CopyableError message={signError} />}

        {selectedAssignments.length === 0 && decoded.inputs.length > 0 && (
          <Text size={12} weight="medium" color="brand" opacity={50}>
            {SIGN_TRANSACTION_COPY.selectInputHint}
          </Text>
        )}

        <Button
          type="button"
          size="md"
          colorScheme="lightBlue-mint"
          disabled={!canSubmit}
          onClick={() => { void handleSign() }}
          className="w-full rounded-[.9375rem] normal-case"
        >
          {formatSignButtonLabel(selectedAssignments.length, signing)}
        </Button>
      </aside>
    </div>
  )
}
