import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Button,
  CheckIcon,
  CloseIcon,
  ErrorIcon,
  EvoServerIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  KeyIcon,
  ServerIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyableError from '@renderer/components/ui/CopyableError'
import CountryFlag from '@renderer/components/ui/CountryFlag'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { API } from '@renderer/api'
import type { ImportedMasternodeKeyDto, MasternodeDto } from '@renderer/api/types'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import {
  KEY_BLOCK_REMOVE_BUTTON_CLASS,
  KEY_BLOCKS_LIST_CLASS,
  KEY_CARD_ERROR_CLASS,
  KEY_CARD_MATCHED_CLASS,
  KEY_CARD_NEUTRAL_CLASS,
  KEY_CHECK_POLL_MS,
  KEY_COPY_BUTTON_CLASS,
  KEY_DRAFT_INPUT_CLASS,
  KEY_IMPORT_COPY,
  KEY_IMPORTED_CARD_CLASS,
  KEY_IMPORTED_LIST_CLASS,
  KEY_IMPORTED_NODE_ROW_CLASS,
  KEY_INPUT_CONTAINER_CLASS,
  KEY_MATCHED_NODE_ROW_CLASS,
  KEY_MODAL_TAB_ACTIVE_CLASS,
  KEY_MODAL_TAB_COUNT_ACTIVE_CLASS,
  KEY_MODAL_TAB_COUNT_INACTIVE_CLASS,
  KEY_MODAL_TAB_INACTIVE_CLASS,
  KEY_MODAL_TAB_LIST_CLASS,
} from '@renderer/constants/masternodeKeys'
import {
  MANAGE_KEYS_COPY,
  MASTERNODE_KEY_ROLE_LABELS,
  NODE_MATCHED_FORMS,
} from '@renderer/constants/masternodeNodes'
import { EVO_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { CHIP_ACTION, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import {
  refreshImportedMasternodeKeys,
  refreshMasternodes,
  refreshUnmatchedImportedMasternodeKeys,
  useImportedMasternodeKeys,
  useMasternodes,
} from '@renderer/hooks/useMasternodes'
import type {
  DetectedMasternodeKeyItem,
  KeyVerificationStatus,
  ManageKeysModalTab,
} from '@renderer/types/MasternodeKeyDetection'
import type { KeyImportNotice, ManageMasternodeKeysModalProps } from '@renderer/types/MasternodeNodes'
import { countLabel } from '@renderer/utils/countLabel'
import { getErrorMessage } from '@renderer/utils/error'
import {
  appendUniqueKeyTokens,
  areAllMatchedRolesImported,
  buildImportableKeyEntries,
  detectedKeyPublicIdentifier,
  detectMasternodePrivateKeys,
  extractPastedKeyTokens,
  hasPendingKeyChecks,
  isNetworkMismatchDetection,
  isOperatorKeyDetection,
  isOwnerOrVotingKeyDetection,
  isRedMasternodeKeyItem,
  isRoleAlreadyImportedForMode,
  isRoleUpgradeFromWatchOnly,
  isValidMasternodeKeyDetection,
  isValidMasternodeKeyItem,
  matchedKeyIdentifierLabel,
  primaryImportKeysButtonLabel,
  processDraftKeyInputChange,
  removeInvalidKeysButtonLabel,
  resolveVerifiedMasternodeMatches,
  shortNetworkMismatchLabel,
} from '@renderer/utils/masternodeKeyDetection'
import {
  formatServiceAddress,
  importedKeyRowId,
  importedKeyStatusMessage,
  nodeImportedKeys,
} from '@renderer/utils/masternodeNodes'
import { recordPendingPreRegistrationKey } from '@renderer/utils/sharedRegistration'

export default function ManageMasternodeKeysModal({
  walletId,
  open,
  onClose,
  pendingShares,
  fromSharedWizard = false,
}: ManageMasternodeKeysModalProps): React.JSX.Element {
  const inputId = useId()
  const { status } = useAuth()
  const walletNetwork = status?.network ?? null
  const { desired } = useConnectionModeContext()
  const { importedKeys } = useImportedMasternodeKeys(walletId)
  const { nodes: walletNodes } = useMasternodes(walletId)
  const [activeTab, setActiveTab] = useState<ManageKeysModalTab>('import')
  const [committedTokens, setCommittedTokens] = useState<string[]>([])
  const [draftInput, setDraftInput] = useState('')
  const [verifications, setVerifications] = useState<Record<string, KeyVerificationStatus>>({})
  const [unmatchedWifRoles, setUnmatchedWifRoles] = useState<Record<string, 'owner' | 'voting'>>({})
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importNotice, setImportNotice] = useState<KeyImportNotice | null>(null)
  const [removingKeyId, setRemovingKeyId] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const submitRequestIdRef = useRef(0)
  const verifyEpochRef = useRef(0)
  const inFlightIdsRef = useRef<Set<string>>(new Set())
  const pendingSharesRef = useRef(pendingShares)
  pendingSharesRef.current = pendingShares
  const pendingSharesKey = useMemo(
    () => (pendingShares ?? []).map(share => `${share.index}:${share.ownerAddress}`).join(','),
    [pendingShares],
  )
  const pendingSharesKeyRef = useRef(pendingSharesKey)
  pendingSharesKeyRef.current = pendingSharesKey

  useEffect(() => {
    submitRequestIdRef.current += 1
    verifyEpochRef.current += 1
    inFlightIdsRef.current.clear()
    setActiveTab('import')
    setCommittedTokens([])
    setDraftInput('')
    setVerifications({})
    setUnmatchedWifRoles({})
    setPassword('')
    setPasswordInvalid(false)
    setSubmitting(false)
    setImportError(null)
    setImportNotice(null)
    setRemovingKeyId(null)
    setRemoveError(null)
    return () => {
      submitRequestIdRef.current += 1
      verifyEpochRef.current += 1
      inFlightIdsRef.current.clear()
    }
  }, [walletId, open])

  const detectedItems = useMemo(
    () => detectMasternodePrivateKeys(committedTokens.join('\n'), walletNetwork),
    [committedTokens, walletNetwork],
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
    if (!isValidMasternodeKeyDetection(detection)) return
    const capturedSharesKey = pendingSharesKeyRef.current
    inFlightIdsRef.current.add(item.id)
    try {
      let nextStatus: KeyVerificationStatus
      if (isOperatorKeyDetection(detection)) {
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
          pendingShares: pendingSharesRef.current,
        })
      }
      if (epoch !== verifyEpochRef.current) return
      if (isOwnerOrVotingKeyDetection(detection) && capturedSharesKey !== pendingSharesKeyRef.current) return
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
    setVerifications((prev) => {
      let changed = false
      const next: Record<string, KeyVerificationStatus> = {}
      for (const [id, status] of Object.entries(prev)) {
        const isAddressOrWif = id.startsWith('wif:') || id.startsWith('address:') || id.startsWith('pubkey:')
        if (isAddressOrWif && (status.status === 'unmatched' || status.status === 'pending-share')) {
          inFlightIdsRef.current.delete(id)
          changed = true
          continue
        }
        next[id] = status
      }
      return changed ? next : prev
    })
  }, [open, pendingSharesKey])

  useEffect(() => {
    if (!open) return
    const epoch = verifyEpochRef.current
    for (const item of validItems) {
      if (verifications[item.id] != null || inFlightIdsRef.current.has(item.id)) continue
      void verifyKeyItem(item, walletId, epoch)
    }
  }, [open, walletId, validItems, verifications, pendingSharesKey])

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
    () => buildImportableKeyEntries(detectedItems, verifications, importedKeys, unmatchedWifRoles),
    [detectedItems, verifications, importedKeys, unmatchedWifRoles],
  )
  const importableKeyCount = useMemo(
    () => new Set(importableEntries.map(entry => entry.keyId)).size,
    [importableEntries],
  )
  const needsPassword = useMemo(
    () => importableEntries.some(entry => entry.hasSecret),
    [importableEntries],
  )

  const redItems = useMemo(
    () => detectedItems.filter(item => isRedMasternodeKeyItem(item, verifications)),
    [detectedItems, verifications],
  )

  const matchedNodesByKey = useMemo(() => {
    const map = new Map<string, MasternodeDto[]>()
    for (const key of importedKeys) {
      const id = importedKeyRowId(key)
      map.set(id, walletNodes.filter(node => nodeImportedKeys(node, [key]).length > 0))
    }
    return map
  }, [importedKeys, walletNodes])

  const busy = submitting || removingKeyId != null
  const hasDraft = committedTokens.length > 0 || draftInput.trim().length > 0
  const canImport = !busy && !hasPendingChecks && importableEntries.length > 0 && (!needsPassword || password.length > 0)

  const removeVerificationEntries = (ids: readonly string[]): void => {
    if (ids.length === 0) return
    for (const id of ids) {
      inFlightIdsRef.current.delete(id)
    }
    setVerifications((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of ids) {
        if (id in next) {
          delete next[id]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }

  const commitDraftTokens = (raw: string): void => {
    const tokens = extractPastedKeyTokens(raw)
    if (tokens.length > 0) {
      setCommittedTokens(prev => appendUniqueKeyTokens(prev, tokens))
    }
    setDraftInput('')
    setImportError(null)
    setImportNotice(null)
  }

  const handleRemoveItem = (item: DetectedMasternodeKeyItem): void => {
    if (busy) return
    setCommittedTokens(prev => prev.filter(token => token !== item.rawToken))
    removeVerificationEntries([item.id])
    setImportError(null)
    setImportNotice(null)
  }

  const handleRemoveInvalid = (): void => {
    if (busy || redItems.length === 0) return
    const redTokens = new Set(redItems.map(item => item.rawToken))
    const redIds = redItems.map(item => item.id)
    setCommittedTokens(prev => prev.filter(token => !redTokens.has(token)))
    removeVerificationEntries(redIds)
    setImportError(null)
    setImportNotice(null)
  }

  const resetDraft = (): void => {
    verifyEpochRef.current += 1
    inFlightIdsRef.current.clear()
    setCommittedTokens([])
    setDraftInput('')
    setVerifications({})
    setUnmatchedWifRoles({})
    setPassword('')
    setPasswordInvalid(false)
    setImportError(null)
    setImportNotice(null)
  }

  const recordPreRegistrationIfUnmatched = (
    entry: { keyId: string; role: 'owner' | 'voting' | 'operator' },
    matched: readonly unknown[] | null,
  ): void => {
    if (matched != null && matched.length > 0) return
    const item = detectedItems.find(candidate => candidate.id === entry.keyId)
    if (item == null || !isValidMasternodeKeyDetection(item.detection)) return
    recordPendingPreRegistrationKey(walletId, {
      role: entry.role,
      publicKey: detectedKeyPublicIdentifier(item.detection),
    })
  }

  const handleImport = async (): Promise<void> => {
    if (!canImport) return
    const requestId = ++submitRequestIdRef.current
    setSubmitting(true)
    setPasswordInvalid(false)
    setImportError(null)
    setImportNotice(null)
    let importedAny = false
    try {
      if (needsPassword) {
        const valid = await API.verifyWalletPassword(walletId, password)
        if (!valid) {
          if (requestId === submitRequestIdRef.current) setPasswordInvalid(true)
          return
        }
      }
      const matchedHashes = new Set<string>()
      let anyRpcOwnerUnmatched = false
      let anyNullMatch = false

      if (importableEntries.length === 1) {
        const entry = importableEntries[0]
        const matched = entry.hasSecret
          ? await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey, password)
          : await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey)
        importedAny = true
        recordPreRegistrationIfUnmatched(entry, matched)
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
          setCommittedTokens([])
          setDraftInput('')
          setVerifications({})
          setUnmatchedWifRoles({})
          setPassword('')
        }
        return
      }

      for (const entry of importableEntries) {
        const matched = entry.hasSecret
          ? await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey, password)
          : await API.importMasternodeKey(walletId, entry.role, entry.normalizedKey)
        importedAny = true
        recordPreRegistrationIfUnmatched(entry, matched)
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
        const base = importableKeyCount === 1
          ? MANAGE_KEYS_COPY.keyImportedNotice
          : MANAGE_KEYS_COPY.multiImportedNoticeTemplate.replace('{count}', String(importableKeyCount))
        const message = anyNullMatch
          ? base
          : `${base} (${countLabel(matchedHashes.size, NODE_MATCHED_FORMS)})`
        setImportNotice({
          tone: anyRpcOwnerUnmatched ? AlertTone.Info : AlertTone.Success,
          message: anyRpcOwnerUnmatched ? `${message} — ${MANAGE_KEYS_COPY.keySavedForP2PNotice}` : message,
        })
        verifyEpochRef.current += 1
        inFlightIdsRef.current.clear()
        setCommittedTokens([])
        setDraftInput('')
        setVerifications({})
        setUnmatchedWifRoles({})
        setPassword('')
      }
    } catch (err) {
      if (importedAny) {
        await Promise.all([
          refreshImportedMasternodeKeys(walletId),
          refreshUnmatchedImportedMasternodeKeys(walletId),
          refreshMasternodes(walletId),
        ]).catch(() => {})
      }
      if (requestId === submitRequestIdRef.current) setImportError(getErrorMessage(err))
    } finally {
      if (requestId === submitRequestIdRef.current) setSubmitting(false)
    }
  }

  const handleRemoveImportedKey = async (key: ImportedMasternodeKeyDto): Promise<void> => {
    if (busy) return
    const keyId = importedKeyRowId(key)
    setRemovingKeyId(keyId)
    setRemoveError(null)
    try {
      await API.removeMasternodeKey(walletId, key)
      await Promise.all([
        refreshImportedMasternodeKeys(walletId),
        refreshUnmatchedImportedMasternodeKeys(walletId),
        refreshMasternodes(walletId),
      ])
    } catch (err) {
      setRemoveError(getErrorMessage(err))
    } finally {
      setRemovingKeyId(null)
    }
  }

  const primaryImportLabel = primaryImportKeysButtonLabel(importableEntries, verifications)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={MANAGE_KEYS_COPY.title}
      description={KEY_IMPORT_COPY.modalDescription}
      size={ModalSize.Lg}
      dismissible={!busy}
    >
      <div role={'tablist'} className={KEY_MODAL_TAB_LIST_CLASS}>
        <button
          id={`${inputId}-tab-import`}
          type={'button'}
          role={'tab'}
          aria-selected={activeTab === 'import'}
          aria-controls={`${inputId}-panel-import`}
          onClick={() => setActiveTab('import')}
          className={activeTab === 'import' ? KEY_MODAL_TAB_ACTIVE_CLASS : KEY_MODAL_TAB_INACTIVE_CLASS}
        >
          <span>{KEY_IMPORT_COPY.importTabLabel}</span>
        </button>
        <button
          id={`${inputId}-tab-imported`}
          type={'button'}
          role={'tab'}
          aria-selected={activeTab === 'imported'}
          aria-controls={`${inputId}-panel-imported`}
          onClick={() => {
            setRemoveError(null)
            setActiveTab('imported')
          }}
          className={activeTab === 'imported' ? KEY_MODAL_TAB_ACTIVE_CLASS : KEY_MODAL_TAB_INACTIVE_CLASS}
        >
          <span>{KEY_IMPORT_COPY.importedKeysTabLabel}</span>
          <span className={activeTab === 'imported' ? KEY_MODAL_TAB_COUNT_ACTIVE_CLASS : KEY_MODAL_TAB_COUNT_INACTIVE_CLASS}>
            {importedKeys.length}
          </span>
        </button>
      </div>

      {activeTab === 'import' ? (
        <>
          <form
            id={`${inputId}-panel-import`}
            role={'tabpanel'}
            aria-labelledby={`${inputId}-tab-import`}
            onSubmit={(event) => {
              event.preventDefault()
              void handleImport()
            }}
            className={`mt-3 flex flex-col gap-3 ${SURFACE_SECTION}`}
          >
            <div className={'flex flex-col gap-1.5'}>
              <div className={'flex items-center justify-between gap-2'}>
                <label htmlFor={inputId} className={'flex items-center gap-1.5'}>
                  <KeyIcon size={13} color={'currentColor'} className={'dash-text-primary'} />
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{KEY_IMPORT_COPY.inputLabel}</Text>
                </label>
                {redItems.length > 0 && (
                  <button
                    type={'button'}
                    onClick={handleRemoveInvalid}
                    disabled={busy}
                    className={CHIP_ACTION}
                  >
                    {removeInvalidKeysButtonLabel(redItems.length)}
                  </button>
                )}
              </div>

              <div
                className={KEY_INPUT_CONTAINER_CLASS}
                onClick={(event) => {
                  if (event.target === event.currentTarget) inputRef.current?.focus()
                }}
              >
                {detectedItems.length > 0 && (
                  <div className={KEY_BLOCKS_LIST_CLASS}>
                    {detectedItems.map((item) => {
                      const { detection } = item

                      const removeButton = (
                        <button
                          type={'button'}
                          onClick={() => handleRemoveItem(item)}
                          disabled={busy}
                          aria-label={KEY_IMPORT_COPY.removeKeyLabel}
                          className={KEY_BLOCK_REMOVE_BUTTON_CLASS}
                        >
                          <CloseIcon size={10} />
                        </button>
                      )

                      if (detection.kind === 'invalid') {
                        return (
                          <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                            <ErrorIcon size={14} color={'currentColor'} className={'shrink-0 text-red-500'} />
                            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                              {item.rawToken}
                            </HighlightedIdentifier>
                            <Text size={12} weight={'medium'} color={'red'} className={'shrink-0 text-[0.6875rem]! font-semibold!'}>
                              {KEY_IMPORT_COPY.invalidKeyShort}
                            </Text>
                            {removeButton}
                          </div>
                        )
                      }

                      if (isNetworkMismatchDetection(detection) && (detection.kind === 'wif' || detection.kind === 'address')) {
                        return (
                          <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                            <ErrorIcon size={14} color={'currentColor'} className={'shrink-0 text-red-500'} />
                            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                              {item.rawToken}
                            </HighlightedIdentifier>
                            <Text size={12} weight={'medium'} color={'red'} className={'shrink-0 text-[0.6875rem]! font-semibold!'}>
                              {shortNetworkMismatchLabel(detection.keyNetwork, detection.kind)}
                            </Text>
                            {removeButton}
                          </div>
                        )
                      }

                      const pubOrAddr = detectedKeyPublicIdentifier(detection)
                      const isWatchOnly = !detection.hasSecret
                      const isOperator = isOperatorKeyDetection(detection)
                      const showDerivedAddressRow = (detection.kind === 'wif' || detection.kind === 'pubkey') && detection.address != null
                      const verification: KeyVerificationStatus = verifications[item.id] ?? { status: 'checking' }

                      if (verification.status === 'checking') {
                        return (
                          <div key={item.id} className={KEY_CARD_NEUTRAL_CLASS}>
                            <Spinner size={13} className={'shrink-0'} />
                            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                              {item.rawToken}
                            </HighlightedIdentifier>
                            {isWatchOnly && (
                              <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.watchOnlyBadge} />
                            )}
                            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>
                              {KEY_IMPORT_COPY.checkingShort}
                            </Text>
                            {removeButton}
                          </div>
                        )
                      }

                      if (verification.status === 'error') {
                        return (
                          <div key={item.id} className={KEY_CARD_ERROR_CLASS}>
                            <ErrorIcon size={14} color={'currentColor'} className={'shrink-0 text-red-500'} />
                            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                              {item.rawToken}
                            </HighlightedIdentifier>
                            <Text size={12} weight={'medium'} color={'red'} className={'shrink-0 text-[0.6875rem]! font-semibold!'}>
                              {verification.message}
                            </Text>
                            {removeButton}
                          </div>
                        )
                      }

                      if (verification.status === 'pending-share') {
                        const alreadyImported = isRoleAlreadyImportedForMode('owner', pubOrAddr, detection.hasSecret, importedKeys)
                        const isUpgrade = isRoleUpgradeFromWatchOnly('owner', pubOrAddr, detection.hasSecret, importedKeys)
                        const sharesText = verification.shareIndices.map(index => `#${index + 1}`).join(', ')
                        return (
                          <div key={item.id} className={KEY_CARD_MATCHED_CLASS}>
                            <div className={'flex items-center gap-2'}>
                              <CheckIcon size={13} color={'currentColor'} className={'shrink-0 text-emerald-700 dark:text-dash-green [&_circle]:hidden'} />
                              <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                                {item.rawToken}
                              </HighlightedIdentifier>
                              <div className={'flex shrink-0 flex-wrap items-center gap-1'}>
                                <CustomBadge variant={'accent'} size={'xs'} text={MASTERNODE_KEY_ROLE_LABELS.owner} />
                                {isWatchOnly && (
                                  <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.watchOnlyBadge} />
                                )}
                                {isUpgrade && (
                                  <CustomBadge variant={'accent'} size={'xs'} text={KEY_IMPORT_COPY.upgradeBadge} />
                                )}
                                <CustomBadge variant={'default'} size={'xs'} text={KEY_IMPORT_COPY.pendingShareBadge} />
                                {alreadyImported && (
                                  <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.alreadyImportedBadge} />
                                )}
                              </div>
                              {removeButton}
                            </div>
                            {showDerivedAddressRow && (
                              <div className={'flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-5'}>
                                <Text size={10} weight={'medium'} color={'brand'} className={'font-semibold! opacity-55!'}>
                                  {KEY_IMPORT_COPY.ownerAddressLabel}
                                </Text>
                                <HighlightedIdentifier className={'min-w-0 font-mono! text-[0.6875rem]! break-all opacity-85'}>
                                  {pubOrAddr}
                                </HighlightedIdentifier>
                              </div>
                            )}
                            <div className={KEY_MATCHED_NODE_ROW_CLASS}>
                              <Text size={10} weight={'medium'} color={'brand'} className={'font-semibold! opacity-75!'}>
                                {KEY_IMPORT_COPY.pendingShareMatchTemplate.replace('{shares}', sharesText)}
                              </Text>
                            </div>
                          </div>
                        )
                      }

                      if (verification.status === 'unmatched' || verification.status === 'syncing') {
                        const isSyncing = verification.status === 'syncing'
                        const activeRole = isOperator ? 'operator' : (unmatchedWifRoles[item.id] ?? 'owner')
                        const alreadyImported = isRoleAlreadyImportedForMode(activeRole, pubOrAddr, detection.hasSecret, importedKeys)
                        const isUpgrade = isRoleUpgradeFromWatchOnly(activeRole, pubOrAddr, detection.hasSecret, importedKeys)
                        return (
                          <div key={item.id} className={`${KEY_CARD_NEUTRAL_CLASS} flex-col! items-stretch! gap-1.5 py-2`}>
                            <div className={'flex items-center gap-2'}>
                              {isSyncing ? (
                                <Spinner size={13} className={'shrink-0'} />
                              ) : (
                                <KeyIcon size={13} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                              )}
                              <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                                {item.rawToken}
                              </HighlightedIdentifier>
                              <div className={'flex shrink-0 flex-wrap items-center gap-1'}>
                                <CustomBadge
                                  variant={'muted'}
                                  size={'xs'}
                                  text={isSyncing ? KEY_IMPORT_COPY.listSyncingBadge : KEY_IMPORT_COPY.noOnChainMatchBadge}
                                />
                                {isWatchOnly && (
                                  <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.watchOnlyBadge} />
                                )}
                                {isUpgrade && (
                                  <CustomBadge variant={'accent'} size={'xs'} text={KEY_IMPORT_COPY.upgradeBadge} />
                                )}
                                {isOperator && (
                                  <CustomBadge variant={'accent'} size={'xs'} text={MASTERNODE_KEY_ROLE_LABELS.operator} />
                                )}
                                {alreadyImported && (
                                  <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.alreadyImportedBadge} />
                                )}
                              </div>
                              {removeButton}
                            </div>
                            {!isOperator && (
                              <div className={'flex flex-wrap items-center justify-between gap-2 pl-5'}>
                                {showDerivedAddressRow ? (
                                  <div className={'flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5'}>
                                    <Text size={10} weight={'medium'} color={'brand'} className={'font-semibold! opacity-55!'}>
                                      {KEY_IMPORT_COPY.derivedAddressLabel}
                                    </Text>
                                    <HighlightedIdentifier className={'min-w-0 font-mono! text-[0.6875rem]! break-all opacity-85'}>
                                      {pubOrAddr}
                                    </HighlightedIdentifier>
                                  </div>
                                ) : <span />}
                                <div className={'flex shrink-0 items-center gap-1'} role={'group'} aria-label={MANAGE_KEYS_COPY.roleLabel}>
                                  {(['owner', 'voting'] as const).map((roleOption) => {
                                    const active = activeRole === roleOption
                                    return (
                                      <button
                                        key={roleOption}
                                        type={'button'}
                                        disabled={busy}
                                        aria-pressed={active}
                                        onClick={() => setUnmatchedWifRoles(prev => ({ ...prev, [item.id]: roleOption }))}
                                        className={`rounded-md px-2 py-0.5 text-[0.6875rem] font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                                          active
                                            ? 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                                            : 'dash-block-accent-10 dash-text-default opacity-70 hover:opacity-100'
                                        }`}
                                      >
                                        {MASTERNODE_KEY_ROLE_LABELS[roleOption]}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      }

                      const allImported = areAllMatchedRolesImported(verification.roles, pubOrAddr, importedKeys, detection.hasSecret)
                      const isUpgrade = verification.roles.some(role =>
                        isRoleUpgradeFromWatchOnly(role, pubOrAddr, detection.hasSecret, importedKeys),
                      )

                      return (
                        <div key={item.id} className={KEY_CARD_MATCHED_CLASS}>
                          <div className={'flex items-center gap-2'}>
                            <CheckIcon size={13} color={'currentColor'} className={'shrink-0 text-emerald-700 dark:text-dash-green [&_circle]:hidden'} />
                            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                              {item.rawToken}
                            </HighlightedIdentifier>
                            <div className={'flex shrink-0 flex-wrap items-center gap-1'}>
                              {verification.roles.map(role => (
                                <CustomBadge key={role} variant={'accent'} size={'xs'} text={MASTERNODE_KEY_ROLE_LABELS[role]} />
                              ))}
                              {isWatchOnly && (
                                <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.watchOnlyBadge} />
                              )}
                              {isUpgrade && (
                                <CustomBadge variant={'accent'} size={'xs'} text={KEY_IMPORT_COPY.upgradeBadge} />
                              )}
                              {allImported && (
                                <CustomBadge variant={'muted'} size={'xs'} text={KEY_IMPORT_COPY.alreadyImportedBadge} />
                              )}
                            </div>
                            {removeButton}
                          </div>

                          {showDerivedAddressRow && (
                            <div className={'flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-5'}>
                              <Text size={10} weight={'medium'} color={'brand'} className={'font-semibold! opacity-55!'}>
                                {matchedKeyIdentifierLabel(verification.roles)}
                              </Text>
                              <HighlightedIdentifier className={'min-w-0 font-mono! text-[0.6875rem]! break-all opacity-85'}>
                                {pubOrAddr}
                              </HighlightedIdentifier>
                            </div>
                          )}

                          <div className={'flex flex-col gap-1'}>
                            {verification.nodes.map((match) => {
                              const isEvo = match.node.type === EVO_MASTERNODE_TYPE
                              return (
                                <div key={match.node.proTxHash} className={KEY_MATCHED_NODE_ROW_CLASS}>
                                  <div className={'flex min-w-0 flex-1 items-center gap-1.5'}>
                                    {isEvo ? (
                                      <EvoServerIcon size={13} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                                    ) : (
                                      <ServerIcon size={13} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                                    )}
                                    <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-[0.625rem]! leading-3.5! [&>div]:leading-3.5! font-semibold! break-all'}>
                                      {match.node.proTxHash}
                                    </HighlightedIdentifier>
                                  </div>
                                  <div className={'flex shrink-0 items-center gap-1.5'}>
                                    {verification.roles.length > 1 && match.roles.map(role => (
                                      <CustomBadge key={role} size={'xs'} variant={'muted'} text={MASTERNODE_KEY_ROLE_LABELS[role]} />
                                    ))}
                                    <CountryFlag code={match.node.countryCode} size={'sm'} />
                                    <Text size={10} weight={'medium'} color={'brand'} className={'opacity-65! tabular-nums whitespace-nowrap'}>
                                      {formatServiceAddress(match.node.serviceAddress)}
                                    </Text>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                <input
                  id={inputId}
                  ref={inputRef}
                  type={'text'}
                  value={draftInput}
                  onChange={(event) => {
                    setImportError(null)
                    setImportNotice(null)
                    const update = processDraftKeyInputChange(event.target.value, walletNetwork)
                    if (update.tokensToCommit.length > 0) {
                      setCommittedTokens(prev => appendUniqueKeyTokens(prev, update.tokensToCommit))
                    }
                    setDraftInput(update.draftInput)
                  }}
                  onPaste={(event) => {
                    const pastedText = event.clipboardData?.getData('text') ?? ''
                    const extracted = extractPastedKeyTokens(pastedText)
                    if (extracted.length > 0) {
                      event.preventDefault()
                      setCommittedTokens(prev => appendUniqueKeyTokens(prev, extracted))
                      setDraftInput('')
                      setImportError(null)
                      setImportNotice(null)
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && draftInput.trim() !== '') {
                      event.preventDefault()
                      commitDraftTokens(draftInput)
                      return
                    }
                    if (event.key === 'Backspace' && draftInput === '' && committedTokens.length > 0 && !busy) {
                      event.preventDefault()
                      const lastItem = detectedItems[detectedItems.length - 1]
                      setCommittedTokens(prev => prev.slice(0, -1))
                      if (lastItem) removeVerificationEntries([lastItem.id])
                      setImportError(null)
                      setImportNotice(null)
                    }
                  }}
                  onBlur={(event) => {
                    if (draftInput.trim() === '') return
                    const nextTarget = event?.relatedTarget
                    if (typeof Element !== 'undefined' && nextTarget instanceof Element && nextTarget.closest('button, [role="button"]') != null) {
                      return
                    }
                    commitDraftTokens(draftInput)
                  }}
                  placeholder={detectedItems.length === 0 ? KEY_IMPORT_COPY.inputPlaceholder : KEY_IMPORT_COPY.addAnotherKeyPlaceholder}
                  autoComplete={'off'}
                  autoCorrect={'off'}
                  autoCapitalize={'off'}
                  spellCheck={false}
                  aria-invalid={importError || redItems.length > 0 ? true : undefined}
                  disabled={busy}
                  autoFocus
                  className={KEY_DRAFT_INPUT_CLASS}
                />
              </div>

              {!hasDraft && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[135%]'}>
                  {KEY_IMPORT_COPY.autoDetectHint}
                </Text>
              )}
            </div>

            {importableEntries.length > 0 && needsPassword && (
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
          ) : fromSharedWizard && importNotice != null ? (
            <ModalActions
              secondary={{
                label: MANAGE_KEYS_COPY.close,
                onClick: onClose,
                disabled: busy,
              }}
              primary={{
                label: KEY_IMPORT_COPY.returnToWizardLabel,
                onClick: onClose,
                disabled: busy,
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
        </>
      ) : (
        <>
          <div
            id={`${inputId}-panel-imported`}
            role={'tabpanel'}
            aria-labelledby={`${inputId}-tab-imported`}
            className={`mt-3 flex flex-col gap-3 ${SURFACE_SECTION}`}
          >
            {importedKeys.length === 0 ? (
              <div className={'flex flex-col items-center gap-1 py-8 text-center'}>
                <Text size={14} weight={'bold'} color={'brand'}>
                  {KEY_IMPORT_COPY.importedKeysEmptyTitle}
                </Text>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {KEY_IMPORT_COPY.importedKeysEmptyDescription}
                </Text>
              </div>
            ) : (
              <div className={KEY_IMPORTED_LIST_CLASS}>
                {importedKeys.map((key) => {
                  const id = importedKeyRowId(key)
                  const matchedNodes = matchedNodesByKey.get(id) ?? []
                  const isRemoving = removingKeyId === id
                  return (
                    <div key={id} className={KEY_IMPORTED_CARD_CLASS}>
                      <div className={'flex flex-wrap items-center justify-between gap-2'}>
                        <div className={'flex flex-wrap items-center gap-1.5'}>
                          <CustomBadge
                            variant={'accent'}
                            size={'xs'}
                            text={MASTERNODE_KEY_ROLE_LABELS[key.role]}
                          />
                          <CustomBadge
                            variant={key.hasPrivateKey ? 'accent' : 'muted'}
                            size={'xs'}
                            text={key.hasPrivateKey ? KEY_IMPORT_COPY.signingBadge : KEY_IMPORT_COPY.watchOnlyBadge}
                          />
                          <CustomBadge
                            variant={'muted'}
                            size={'xs'}
                            text={matchedNodes.length > 0
                              ? countLabel(matchedNodes.length, NODE_MATCHED_FORMS)
                              : KEY_IMPORT_COPY.noOnChainMatchBadge}
                          />
                        </div>
                        <button
                          type={'button'}
                          disabled={busy}
                          onClick={() => { void handleRemoveImportedKey(key) }}
                          className={CHIP_ACTION}
                        >
                          {isRemoving ? KEY_IMPORT_COPY.removingButton : KEY_IMPORT_COPY.removeButton}
                        </button>
                      </div>

                      <div className={'flex items-center gap-2'}>
                        <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                          {key.publicKey}
                        </HighlightedIdentifier>
                        <CopyButton
                          text={key.publicKey}
                          label={KEY_IMPORT_COPY.copyPublicKeyLabel}
                          className={KEY_COPY_BUTTON_CLASS}
                        />
                      </div>

                      {matchedNodes.length > 0 && (
                        <div className={'flex flex-col gap-1'}>
                          {matchedNodes.map((node) => {
                            const isEvo = node.type === EVO_MASTERNODE_TYPE
                            return (
                              <div key={node.proTxHash} className={KEY_IMPORTED_NODE_ROW_CLASS}>
                                <div className={'flex min-w-0 flex-1 items-center gap-1.5'}>
                                  {isEvo ? (
                                    <EvoServerIcon size={13} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                                  ) : (
                                    <ServerIcon size={13} color={'currentColor'} className={'shrink-0 dash-text-primary'} />
                                  )}
                                  <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-[0.625rem]! leading-3.5! [&>div]:leading-3.5! font-semibold! break-all'}>
                                    {node.proTxHash}
                                  </HighlightedIdentifier>
                                </div>
                                <div className={'flex shrink-0 items-center gap-1.5'}>
                                  <CountryFlag code={node.countryCode} size={'sm'} />
                                  <Text size={10} weight={'medium'} color={'brand'} className={'opacity-65! tabular-nums whitespace-nowrap'}>
                                    {formatServiceAddress(node.serviceAddress)}
                                  </Text>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {removeError && <CopyableError message={removeError} />}
          </div>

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
        </>
      )}
    </Modal>
  )
}
