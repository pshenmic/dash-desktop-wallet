import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Button,
  CheckIcon,
  EvoServerIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  ServerIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyableError from '@renderer/components/ui/CopyableError'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { API } from '@renderer/api'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import {
  KEY_CARD_ERROR_CLASS,
  KEY_CARD_MATCHED_CLASS,
  KEY_CARD_NEUTRAL_CLASS,
  KEY_CHECK_POLL_MS,
  KEY_IMPORT_COPY,
  KEY_MATCHED_NODE_ROW_CLASS,
} from '@renderer/constants/masternodeKeys'
import {
  MANAGE_KEYS_COPY,
  MASTERNODE_KEY_ROLE_LABELS,
  NODE_MATCHED_FORMS,
} from '@renderer/constants/masternodeNodes'
import { EVO_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import {
  refreshImportedMasternodeKeys,
  refreshMasternodes,
  refreshUnmatchedImportedMasternodeKeys,
  useImportedMasternodeKeys,
} from '@renderer/hooks/useMasternodes'
import type { DetectedMasternodeKeyItem, KeyVerificationStatus } from '@renderer/types/MasternodeKeyDetection'
import type { KeyImportNotice, ManageMasternodeKeysModalProps } from '@renderer/types/MasternodeNodes'
import { countLabel } from '@renderer/utils/countLabel'
import { getErrorMessage } from '@renderer/utils/error'
import {
  areAllMatchedRolesImported,
  buildImportableKeyEntries,
  detectedKeyPublicIdentifier,
  detectedNetworkMismatchMessage,
  detectMasternodePrivateKeys,
  hasPendingKeyChecks,
  importRoleButtonLabel,
  isValidMasternodeKeyItem,
  resolveVerifiedMasternodeMatches,
} from '@renderer/utils/masternodeKeyDetection'
import { formatServiceAddress, importedKeyStatusMessage } from '@renderer/utils/masternodeNodes'

export default function ManageMasternodeKeysModal({
  walletId,
  open,
  onClose,
}: ManageMasternodeKeysModalProps): React.JSX.Element {
  const inputId = useId()
  const { status } = useAuth()
  const walletNetwork = status?.network ?? null
  const { desired } = useConnectionModeContext()
  const { importedKeys } = useImportedMasternodeKeys(walletId)
  const [privateKeysInput, setPrivateKeysInput] = useState('')
  const [verifications, setVerifications] = useState<Record<string, KeyVerificationStatus>>({})
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importNotice, setImportNotice] = useState<KeyImportNotice | null>(null)
  const submitRequestIdRef = useRef(0)
  const verifyEpochRef = useRef(0)
  const inFlightIdsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    submitRequestIdRef.current += 1
    verifyEpochRef.current += 1
    inFlightIdsRef.current.clear()
    setPrivateKeysInput('')
    setVerifications({})
    setPassword('')
    setPasswordInvalid(false)
    setSubmitting(false)
    setImportError(null)
    setImportNotice(null)
    return () => {
      submitRequestIdRef.current += 1
      verifyEpochRef.current += 1
      inFlightIdsRef.current.clear()
    }
  }, [walletId, open])

  const detectedItems = useMemo(
    () => detectMasternodePrivateKeys(privateKeysInput, walletNetwork),
    [privateKeysInput, walletNetwork],
  )

  const validItems = useMemo(
    () => detectedItems.filter(isValidMasternodeKeyItem),
    [detectedItems],
  )

  const verifyKeyItem = async (
    item: DetectedMasternodeKeyItem,
    targetWalletId: string,
    epoch: number,
  ): Promise<void> => {
    const { detection } = item
    if (detection.kind !== 'bls' && (detection.kind !== 'wif' || detection.networkMismatch)) return
    inFlightIdsRef.current.add(item.id)
    try {
      let nextStatus: KeyVerificationStatus
      if (detection.kind === 'bls') {
        const operatorNodes = await API.checkMasternodeKey(targetWalletId, 'operator', detection.normalizedKey)
        nextStatus = resolveVerifiedMasternodeMatches({ kind: 'bls', operatorNodes })
      } else {
        const [ownerNodes, votingNodes] = await Promise.all([
          API.checkMasternodeKey(targetWalletId, 'owner', detection.normalizedKey),
          API.checkMasternodeKey(targetWalletId, 'voting', detection.normalizedKey),
        ])
        nextStatus = resolveVerifiedMasternodeMatches({
          kind: 'wif',
          address: detection.address,
          ownerNodes,
          votingNodes,
        })
      }
      if (epoch !== verifyEpochRef.current) return
      setVerifications(prev => ({ ...prev, [item.id]: nextStatus }))
    } catch (err) {
      if (epoch !== verifyEpochRef.current) return
      setVerifications(prev => ({
        ...prev,
        [item.id]: { status: 'error', message: getErrorMessage(err) },
      }))
    } finally {
      inFlightIdsRef.current.delete(item.id)
    }
  }

  useEffect(() => {
    if (!open) return
    const epoch = verifyEpochRef.current
    for (const item of validItems) {
      if (verifications[item.id] != null || inFlightIdsRef.current.has(item.id)) continue
      void verifyKeyItem(item, walletId, epoch)
    }
  }, [open, walletId, validItems, verifications])

  const syncingItems = useMemo(
    () => validItems.filter(item => verifications[item.id]?.status === 'syncing'),
    [validItems, verifications],
  )

  useEffect(() => {
    if (!open || syncingItems.length === 0) return
    const epoch = verifyEpochRef.current
    const timer = setInterval(() => {
      for (const item of syncingItems) {
        if (inFlightIdsRef.current.has(item.id)) continue
        void verifyKeyItem(item, walletId, epoch)
      }
    }, KEY_CHECK_POLL_MS)
    return () => clearInterval(timer)
  }, [open, walletId, syncingItems])

  const hasPendingChecks = hasPendingKeyChecks(validItems, verifications)

  const importableEntries = useMemo(
    () => buildImportableKeyEntries(detectedItems, verifications, importedKeys),
    [detectedItems, verifications, importedKeys],
  )

  const hasInvalidItem = detectedItems.some(
    item => item.detection.kind === 'invalid' || (item.detection.kind === 'wif' && item.detection.networkMismatch),
  )
  const busy = submitting
  const hasDraft = detectedItems.length > 0 || privateKeysInput.trim().length > 0
  const canImport = !busy && !hasPendingChecks && importableEntries.length > 0 && password.length > 0

  const resetDraft = (): void => {
    verifyEpochRef.current += 1
    inFlightIdsRef.current.clear()
    setPrivateKeysInput('')
    setVerifications({})
    setPassword('')
    setPasswordInvalid(false)
    setImportError(null)
    setImportNotice(null)
  }

  const handleImport = async (): Promise<void> => {
    if (!canImport) return
    const requestId = ++submitRequestIdRef.current
    setSubmitting(true)
    setPasswordInvalid(false)
    setImportError(null)
    setImportNotice(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        if (requestId === submitRequestIdRef.current) setPasswordInvalid(true)
        return
      }
      const matchedHashes = new Set<string>()
      let anyRpcOwnerUnmatched = false
      let anyNullMatch = false

      if (importableEntries.length === 1) {
        const entry = importableEntries[0]
        const matched = await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey, password)
        await Promise.all([
          refreshImportedMasternodeKeys(walletId),
          refreshUnmatchedImportedMasternodeKeys(walletId),
          refreshMasternodes(walletId),
        ])
        if (requestId === submitRequestIdRef.current) {
          setImportNotice({
            tone: desired === 'rpc' && entry.role === 'owner' && matched != null && matched.length === 0
              ? AlertTone.Info
              : AlertTone.Success,
            message: importedKeyStatusMessage(matched, desired, entry.role),
          })
          verifyEpochRef.current += 1
          inFlightIdsRef.current.clear()
          setPrivateKeysInput('')
          setVerifications({})
          setPassword('')
        }
        return
      }

      for (const entry of importableEntries) {
        const matched = await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey, password)
        if (matched == null) anyNullMatch = true
        else {
          for (const node of matched) matchedHashes.add(node.proTxHash)
          if (desired === 'rpc' && entry.role === 'owner' && matched.length === 0) anyRpcOwnerUnmatched = true
        }
      }
      await Promise.all([
        refreshImportedMasternodeKeys(walletId),
        refreshUnmatchedImportedMasternodeKeys(walletId),
        refreshMasternodes(walletId),
      ])
      if (requestId === submitRequestIdRef.current) {
        const base = MANAGE_KEYS_COPY.multiImportedNoticeTemplate.replace('{count}', String(importableEntries.length))
        const message = anyNullMatch
          ? base
          : `${base} (${countLabel(matchedHashes.size, NODE_MATCHED_FORMS)})`
        setImportNotice({
          tone: anyRpcOwnerUnmatched ? AlertTone.Info : AlertTone.Success,
          message: anyRpcOwnerUnmatched ? `${message} — ${MANAGE_KEYS_COPY.keySavedForP2PNotice}` : message,
        })
        verifyEpochRef.current += 1
        inFlightIdsRef.current.clear()
        setPrivateKeysInput('')
        setVerifications({})
        setPassword('')
      }
    } catch (err) {
      if (requestId === submitRequestIdRef.current) setImportError(getErrorMessage(err))
    } finally {
      if (requestId === submitRequestIdRef.current) setSubmitting(false)
    }
  }

  let primaryImportLabel: string = MANAGE_KEYS_COPY.importButton
  if (importableEntries.length === 1) {
    primaryImportLabel = importRoleButtonLabel(importableEntries[0].role)
  } else if (importableEntries.length > 1) {
    primaryImportLabel = MANAGE_KEYS_COPY.importMultipleButton.replace('{count}', String(importableEntries.length))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={MANAGE_KEYS_COPY.title}
      description={MANAGE_KEYS_COPY.description}
      size={ModalSize.Lg}
      dismissible={!busy}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void handleImport()
        }}
        className={`mt-4 flex flex-col gap-3 ${SURFACE_SECTION}`}
      >
        <div className={'flex flex-col gap-1.5'}>
          <label htmlFor={inputId}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MANAGE_KEYS_COPY.privateKeyLabel}</Text>
          </label>
          <div className={`w-full flex flex-col items-stretch py-3 ${FIELD_COMPACT} ${importError || hasInvalidItem ? FIELD_INVALID : ''}`}>
            <textarea
              id={inputId}
              rows={2}
              value={privateKeysInput}
              onChange={(event) => {
                setImportError(null)
                setImportNotice(null)
                setPrivateKeysInput(event.target.value)
              }}
              placeholder={MANAGE_KEYS_COPY.privateKeyPlaceholder}
              autoComplete={'off'}
              autoCorrect={'off'}
              autoCapitalize={'off'}
              spellCheck={false}
              aria-invalid={importError || hasInvalidItem ? true : undefined}
              disabled={busy}
              autoFocus
              className={'min-h-[3.25rem] w-full resize-y bg-transparent p-0 font-mono text-xs leading-relaxed outline-none dash-text-default placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40'}
            />
          </div>
          {!hasDraft && (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[135%]'}>
              {MANAGE_KEYS_COPY.autoDetectHint}
            </Text>
          )}
        </div>

        {detectedItems.length > 0 && (
          <div className={'flex max-h-[22rem] flex-col gap-2 overflow-y-auto scrollbar-custom pr-0.5'}>
            {detectedItems.map((item) => {
              const { detection } = item

              if (detection.kind === 'invalid') {
                return (
                  <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                    <div className={'flex flex-wrap items-center gap-1.5'}>
                      <CustomBadge variant={'error'} text={KEY_IMPORT_COPY.invalidKeyBadge} />
                    </div>
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all'}>
                      {item.rawToken}
                    </HighlightedIdentifier>
                    <CopyableError message={detection.message} />
                  </div>
                )
              }

              const isBls = detection.kind === 'bls'
              const pubOrAddr = detectedKeyPublicIdentifier(detection)
              const identifierLabel = isBls ? MANAGE_KEYS_COPY.detectedPublicKeyLabel : MANAGE_KEYS_COPY.detectedAddressLabel

              if (detection.kind === 'wif' && detection.networkMismatch && walletNetwork != null) {
                return (
                  <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                    <div className={'flex flex-wrap items-center gap-1.5'}>
                      <CustomBadge variant={'accent'} text={MANAGE_KEYS_COPY.detectedWifBadge} />
                      <CustomBadge variant={'muted'} text={detection.keyNetwork} />
                    </div>
                    <div className={'flex flex-col gap-0.5'}>
                      <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{identifierLabel}</Text>
                      <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all'}>
                        {pubOrAddr}
                      </HighlightedIdentifier>
                    </div>
                    <CopyableError message={detectedNetworkMismatchMessage(detection.keyNetwork, walletNetwork)} />
                  </div>
                )
              }

              const verification: KeyVerificationStatus = verifications[item.id] ?? { status: 'checking' }

              if (verification.status === 'checking' || verification.status === 'syncing') {
                return (
                  <div key={item.id} className={KEY_CARD_NEUTRAL_CLASS}>
                    <div className={'flex flex-wrap items-center justify-between gap-2'}>
                      <div className={'flex flex-wrap items-center gap-1.5'}>
                        <CustomBadge
                          variant={'accent'}
                          text={isBls ? MANAGE_KEYS_COPY.detectedBlsBadge : MANAGE_KEYS_COPY.detectedWifBadge}
                        />
                        {detection.kind === 'wif' && <CustomBadge variant={'muted'} text={detection.keyNetwork} />}
                      </div>
                      <div className={'flex items-center gap-1.5'}>
                        <Spinner size={14} />
                        <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                          {verification.status === 'syncing'
                            ? KEY_IMPORT_COPY.waitingForSync
                            : KEY_IMPORT_COPY.checkingMasternodes}
                        </Text>
                      </div>
                    </div>
                    <div className={'flex flex-col gap-0.5'}>
                      <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{identifierLabel}</Text>
                      <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all'}>
                        {pubOrAddr}
                      </HighlightedIdentifier>
                    </div>
                  </div>
                )
              }

              if (verification.status === 'unmatched' || verification.status === 'error') {
                return (
                  <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                    <div className={'flex flex-wrap items-center gap-1.5'}>
                      <CustomBadge
                        variant={'accent'}
                        text={isBls ? MANAGE_KEYS_COPY.detectedBlsBadge : MANAGE_KEYS_COPY.detectedWifBadge}
                      />
                      {detection.kind === 'wif' && <CustomBadge variant={'muted'} text={detection.keyNetwork} />}
                    </div>
                    <div className={'flex flex-col gap-0.5'}>
                      <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{identifierLabel}</Text>
                      <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all'}>
                        {pubOrAddr}
                      </HighlightedIdentifier>
                    </div>
                    {verification.status === 'unmatched' ? (
                      <Text size={12} weight={'medium'} color={'red'}>
                        {KEY_IMPORT_COPY.noMasternodeFound}
                      </Text>
                    ) : (
                      <CopyableError message={verification.message} />
                    )}
                  </div>
                )
              }

              const allImported = areAllMatchedRolesImported(verification.roles, pubOrAddr, importedKeys)

              return (
                <div key={item.id} className={KEY_CARD_MATCHED_CLASS}>
                  <div className={'flex flex-wrap items-center justify-between gap-2'}>
                    <div className={'flex flex-wrap items-center gap-1.5'}>
                      {verification.roles.map(role => (
                        <CustomBadge key={role} variant={'accent'} text={MASTERNODE_KEY_ROLE_LABELS[role]} />
                      ))}
                      {detection.kind === 'wif' && <CustomBadge variant={'muted'} text={detection.keyNetwork} />}
                    </div>
                    {allImported && (
                      <CustomBadge variant={'muted'} text={KEY_IMPORT_COPY.alreadyImportedBadge} />
                    )}
                  </div>

                  <div className={'flex flex-col gap-0.5'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{identifierLabel}</Text>
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all'}>
                      {pubOrAddr}
                    </HighlightedIdentifier>
                  </div>

                  <div className={'flex flex-col gap-1.5'}>
                    {verification.nodes.map((match) => {
                      const isEvo = match.node.type === EVO_MASTERNODE_TYPE
                      return (
                        <div key={match.node.proTxHash} className={KEY_MATCHED_NODE_ROW_CLASS}>
                          <div className={'flex flex-wrap items-center justify-between gap-2'}>
                            <div className={'flex min-w-0 items-center gap-1.5'}>
                              {isEvo ? (
                                <EvoServerIcon size={14} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                              ) : (
                                <ServerIcon size={14} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                              )}
                              <Text size={12} weight={'bold'} color={'brand'} className={'break-all'}>
                                {formatServiceAddress(match.node.serviceAddress)}
                              </Text>
                            </div>
                            {verification.roles.length > 1 && (
                              <div className={'flex flex-wrap items-center gap-1'}>
                                {match.roles.map(role => (
                                  <CustomBadge key={role} variant={'muted'} text={MASTERNODE_KEY_ROLE_LABELS[role]} />
                                ))}
                              </div>
                            )}
                          </div>
                          <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! font-mono! break-all opacity-75'}>
                            {match.node.proTxHash}
                          </HighlightedIdentifier>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {importableEntries.length > 0 && (
          <PasswordField
            id={`${inputId}-password`}
            label={MANAGE_KEYS_COPY.authorizeLabel}
            value={password}
            onChange={(value) => {
              setPasswordInvalid(false)
              setImportError(null)
              setPassword(value)
            }}
            onSubmit={() => { void handleImport() }}
            error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
            disabled={busy}
            autoFocus={false}
          />
        )}

        {importError && <CopyableError message={importError} />}

        {importNotice && (
          <Alert
            tone={importNotice.tone}
            icon={importNotice.tone === AlertTone.Info
              ? <InfoCircleIcon size={16} color={'currentColor'} />
              : <CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />}
            title={importNotice.message}
          />
        )}
      </form>

      {hasDraft ? (
        <ModalActions
          secondary={{
            label: MANAGE_KEYS_COPY.clear,
            onClick: resetDraft,
            disabled: busy,
          }}
          primary={{
            label: submitting ? MANAGE_KEYS_COPY.importing : primaryImportLabel,
            onClick: () => { void handleImport() },
            disabled: !canImport,
            loading: submitting,
          }}
        />
      ) : (
        <div className={'mt-6 flex'}>
          <Button
            type={'button'}
            onClick={onClose}
            disabled={busy}
            variant={'outline'}
            colorScheme={'primary-light'}
            size={'sm'}
            className={'flex-1 rounded-[.9375rem]'}
          >
            {MANAGE_KEYS_COPY.close}
          </Button>
        </div>
      )}
    </Modal>
  )
}
