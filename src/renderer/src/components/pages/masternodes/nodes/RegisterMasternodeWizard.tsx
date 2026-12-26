import { useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type {
  MasternodeRegistrationPreviewDto,
  MasternodeRegistrationResult,
  Outpoint,
  SelectableUtxo,
} from '@renderer/api/types'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import PageHeader from '@renderer/components/ui/PageHeader'
import { COLLATERAL_CONFIRMATION_POLL_MS } from '@renderer/constants'
import {
  COMBINE_COLLATERAL_SELECTION,
  KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
  REGISTER_WIZARD_COPY,
  REGISTER_WIZARD_PANEL_CLASSES,
  REGISTER_WIZARD_STEPS,
} from '@renderer/constants/masternodeRegistration'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import { refreshAddresses } from '@renderer/hooks/useAdresses'
import { invalidateAsyncCache } from '@renderer/hooks/useAsyncWithCache'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { addReceiveRequest, deleteReceiveRequest } from '@renderer/hooks/useReceiveRequests'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import { useWalletUtxos } from '@renderer/hooks/useWalletUtxos'
import type {
  PersistedRegisterWizardState,
  RegisterWizardDraft,
  RegisterWizardProps,
} from '@renderer/types/MasternodeRegistrationWizard'
import { isValidDashChangeAddress } from '@renderer/utils/address'
import { getErrorMessage } from '@renderer/utils/error'
import {
  buildKeyPreviewRegistrationDto,
  eligibleCollateralUtxos,
  isCollateralConfirmationError,
  keyPreviewRequestKey,
  parseOutpoint,
  resolveCollateralSource,
  resolveRegistrationBroadcastGate,
  resolveSelectedCollateralCoin,
  shouldRetryKeyPreviewWithPlaceholderNodeId,
  validateRegistrationWizard,
} from '@renderer/utils/masternodeActions'
import {
  autoSelectCollateralPrepUtxos,
  defaultCollateralLabel,
  ensurePreparedCollateralUtxo,
  fallbackCollateralTargetAddress,
  lockCollateralOutpoint,
  pickFreshCollateralTargetAddress,
  planCollateralInvoiceSync,
  prepOutpointKey,
  requiredCollateralDuffs,
  resolveCreatedCollateralOutpoint,
  spendablePrepUtxos,
  unlockCollateralOutpoint,
} from '@renderer/utils/masternodeCollateralPrep'
import {
  applyRegisterWizardTypeChange,
  clearRegisterWizardDraft,
  getOrCreateRegisterWizardState,
  hasCustomRegisterWizardDraft,
  reconcileRegisterDraftNetworkPorts,
  resetRegisterWizardDraft,
  saveRegisterWizardState,
} from '@renderer/utils/masternodeRegistrationDraft'
import { recordPendingMasternode } from '@renderer/utils/pendingMasternodes'
import { buildCustomFeeProRegPreview, fundedFeeAddressOptions } from '@renderer/utils/proRegCustomFee'
import PrepareCollateralSection from './PrepareCollateralSection'
import {
  RegisterStepAddresses,
  RegisterStepCollateral,
  RegisterStepNetwork,
  RegisterStepNodeType,
  RegisterStepReview,
  RegisterWizardDone,
} from './RegisterWizardSteps'

export default function RegisterMasternodeWizard({
  walletId,
  onBack,
  onOpenNode,
}: RegisterWizardProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const walletDataRevision = status?.walletDataRevision ?? 0
  const { utxos, loading: utxosLoading, error: utxosError, retry: retryUtxos } = useWalletUtxos(walletDataRevision)
  const retryUtxosRef = useRef(retryUtxos)
  retryUtxosRef.current = retryUtxos
  const {
    options: addressOptions,
    receiving,
    change,
    requests,
    claimedAddresses,
    labelsByAddress,
    defaultPayoutAddress,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(walletId)

  const [wizardState, setWizardState] = useState<PersistedRegisterWizardState>(
    () => getOrCreateRegisterWizardState(walletId, network),
  )
  const wizardStateRef = useRef(wizardState)
  wizardStateRef.current = wizardState
  const { step, draft, platformNodeIdMode, prepCoinMode, prepManualKeys, preparedOutpoint, preparedCoin, preparedAtRevision } = wizardState
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [broadcastError, setBroadcastError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [autoPreparing, setAutoPreparing] = useState(false)
  const [autoModalOpen, setAutoModalOpen] = useState(false)
  const [autoModalPassword, setAutoModalPassword] = useState('')
  const [autoModalPasswordInvalid, setAutoModalPasswordInvalid] = useState(false)
  const [autoModalError, setAutoModalError] = useState<string | null>(null)
  const [autoFeeDuffs, setAutoFeeDuffs] = useState<bigint | null>(null)
  const [autoFeeEstimating, setAutoFeeEstimating] = useState(false)
  const [autoFeeError, setAutoFeeError] = useState<string | null>(null)
  const [autoTargetAddress, setAutoTargetAddress] = useState('')
  const [result, setResult] = useState<MasternodeRegistrationResult | null>(null)
  const [completedCollateralAddress, setCompletedCollateralAddress] = useState<string | null>(null)
  const [preview, setPreview] = useState<MasternodeRegistrationPreviewDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewRefreshing, setPreviewRefreshing] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [keyPreview, setKeyPreview] = useState<MasternodeRegistrationPreviewDto | null>(null)
  const [keyPreviewLoading, setKeyPreviewLoading] = useState(false)
  const [keyPreviewError, setKeyPreviewError] = useState<string | null>(null)
  const [platformNodeIdError, setPlatformNodeIdError] = useState<string | null>(null)
  const [keyPreviewRetryNonce, setKeyPreviewRetryNonce] = useState(0)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [coreFeeMultiplier, setCoreFeeMultiplier] = useState(1)
  const [prepUtxoSnapshot, setPrepUtxoSnapshot] = useState<SelectableUtxo[] | null>(null)
  const prevNetworkRef = useRef(network)
  const portsEditedRef = useRef(false)
  const autoLockedOutpointRef = useRef<{ txid: string; vout: number } | null>(null)
  const autoDerivingRef = useRef(false)
  const autoPreparingRef = useRef(false)
  const submittingRef = useRef(false)
  const autoModalNextStepRef = useRef(2)
  const keyPreviewScopeRef = useRef<string | null>(null)
  const keyPreviewDataRef = useRef<MasternodeRegistrationPreviewDto | null>(null)
  keyPreviewDataRef.current = keyPreview
  const platformNodeIdErrorRef = useRef<string | null>(null)
  platformNodeIdErrorRef.current = platformNodeIdError
  const prevKeyPreviewRevisionRef = useRef(walletDataRevision)

  useEffect(() => {
    const prev = prevKeyPreviewRevisionRef.current
    prevKeyPreviewRevisionRef.current = walletDataRevision
    if (prev !== walletDataRevision && platformNodeIdErrorRef.current != null) {
      setKeyPreviewRetryNonce(n => n + 1)
    }
  }, [walletDataRevision])
  const previewLoadedKeyRef = useRef<string | null>(null)
  const previewDataRef = useRef<MasternodeRegistrationPreviewDto | null>(null)
  previewDataRef.current = preview
  const previewErrorRef = useRef<string | null>(null)
  previewErrorRef.current = previewError
  const manualRetryRef = useRef(false)

  const updateWizardState = (
    updater: (current: PersistedRegisterWizardState) => PersistedRegisterWizardState,
  ): void => {
    const next = updater(wizardStateRef.current)
    wizardStateRef.current = next
    setWizardState(next)
    saveRegisterWizardState(walletId, next)
  }

  useEffect(() => {
    if (prepUtxoSnapshot == null && preparedCoin == null) return
    const presentInUtxos = preparedOutpoint != null
      && utxos.some(u => `${u.txid}:${u.vout}` === preparedOutpoint)
    const supersededByRevision = !utxosLoading
      && utxosError == null
      && preparedAtRevision != null
      && walletDataRevision > preparedAtRevision
    if (preparedOutpoint == null || presentInUtxos || supersededByRevision) {
      setPrepUtxoSnapshot(null)
      if (preparedCoin != null || preparedAtRevision != null) {
        updateWizardState(current => ({
          ...current,
          preparedCoin: null,
          preparedAtRevision: null,
        }))
      }
    }
  }, [utxos, utxosLoading, utxosError, walletDataRevision, prepUtxoSnapshot, preparedCoin, preparedOutpoint, preparedAtRevision])

  const effectiveUtxos = useMemo(() => {
    const base = prepUtxoSnapshot ?? utxos
    if (preparedCoin != null && !base.some(u => u.txid === preparedCoin.txid && u.vout === preparedCoin.vout)) {
      return [preparedCoin, ...base]
    }
    return base
  }, [prepUtxoSnapshot, utxos, preparedCoin])

  const releaseAutoLockedOutpoint = (): void => {
    const locked = autoLockedOutpointRef.current
    if (locked == null) return
    autoLockedOutpointRef.current = null
    void unlockCollateralOutpoint(walletId, locked).then(() => retryUtxosRef.current()).catch(() => {})
  }

  const updateDraft = (patch: Partial<RegisterWizardDraft>): void => {
    if (patch.servicePort !== undefined || patch.platformP2PPort !== undefined || patch.platformHttpPort !== undefined) {
      portsEditedRef.current = true
    }
    const nextType = patch.type
    if (nextType !== undefined && nextType !== wizardStateRef.current.draft.type) {
      releaseAutoLockedOutpoint()
      setAutoModalOpen(false)
      setAutoModalPassword('')
      setAutoModalPasswordInvalid(false)
      setAutoModalError(null)
      setAutoFeeDuffs(null)
      setAutoFeeError(null)
      setAutoTargetAddress('')
      autoDerivingRef.current = false
      setPrepUtxoSnapshot(null)
      setPlatformNodeIdError(null)
    }
    updateWizardState((current) => {
      const base = nextType !== undefined ? applyRegisterWizardTypeChange(current, nextType) : current
      return { ...base, active: true, draft: { ...base.draft, ...patch } }
    })
  }

  useEffect(() => {
    const prevNetwork = prevNetworkRef.current
    prevNetworkRef.current = network
    if (prevNetwork == null && network != null && !portsEditedRef.current) {
      updateWizardState((current) => {
        const nextDraft = reconcileRegisterDraftNetworkPorts(current.draft, network)
        return nextDraft === current.draft ? current : { ...current, draft: nextDraft }
      })
    }
  }, [network])

  const collateralCoins = useMemo(
    () => eligibleCollateralUtxos(effectiveUtxos, draft.type),
    [effectiveUtxos, draft.type],
  )
  const resolvedCollateralSource = resolveCollateralSource(draft.collateralSource)
  const autoRequiredDuffs = requiredCollateralDuffs(draft.type)
  const autoSpendableCoins = useMemo(
    () => spendablePrepUtxos(effectiveUtxos),
    [effectiveUtxos],
  )

  useEffect(() => {
    if (utxosLoading || utxosError != null || result != null || resolvedCollateralSource === 'manual') return
    const selected = draft.selectedCollateral.trim()
    const hasExplicitSelection = selected !== '' && selected !== COMBINE_COLLATERAL_SELECTION
    const waitingForPreparedCoin = preparedCoin != null && selected === preparedOutpoint
    const selectedMissing = hasExplicitSelection
      && !waitingForPreparedCoin
      && !collateralCoins.some(coin => `${coin.txid}:${coin.vout}` === selected)
    const noCollateralForAdvancedStep = step > 1 && !hasExplicitSelection && (selected === COMBINE_COLLATERAL_SELECTION || collateralCoins.length === 0)
    if (!selectedMissing && !noCollateralForAdvancedStep) return
    const shouldResetStep = step > 1 && (
      resolvedCollateralSource !== 'auto'
      || noCollateralForAdvancedStep
      || selectedMissing
    )
    if (shouldResetStep) setBroadcastError(null)
    updateWizardState(current => ({
      ...current,
      step: shouldResetStep ? 1 : current.step,
      preparedOutpoint: current.preparedOutpoint === selected || current.preparedCoin == null ? null : current.preparedOutpoint,
      draft: selectedMissing ? { ...current.draft, selectedCollateral: '' } : current.draft,
    }))
  }, [utxosLoading, utxosError, result, resolvedCollateralSource, step, draft.selectedCollateral, preparedOutpoint, preparedCoin, collateralCoins])
  const activeExactOutpoint = useMemo(() => {
    const matched = resolveSelectedCollateralCoin(draft.selectedCollateral, collateralCoins)
    return matched != null ? `${matched.txid}:${matched.vout}` : null
  }, [collateralCoins, draft.selectedCollateral])
  const activeCollateral = activeExactOutpoint ?? draft.selectedCollateral

  const validation = useMemo(
    () => validateRegistrationWizard({ ...draft, selectedCollateral: activeCollateral }, collateralCoins, effectiveUtxos, network, defaultPayoutAddress),
    [draft, activeCollateral, collateralCoins, effectiveUtxos, network, defaultPayoutAddress],
  )
  const autoNeedsCollateral = resolvedCollateralSource === 'auto' && Boolean(validation.autoNeedsCollateralCreation)
  const autoSelectedKeys = useMemo(
    () => (autoNeedsCollateral ? autoSelectCollateralPrepUtxos(autoSpendableCoins, autoRequiredDuffs) : []),
    [autoNeedsCollateral, autoSpendableCoins, autoRequiredDuffs],
  )
  const autoCoinByKey = useMemo(
    () => new Map(autoSpendableCoins.map(coin => [prepOutpointKey(coin), coin])),
    [autoSpendableCoins],
  )
  const autoSelectedOutpoints = useMemo<Outpoint[]>(
    () => autoSelectedKeys.flatMap(key => {
      const coin = autoCoinByKey.get(key)
      return coin != null ? [{ txid: coin.txid, vout: coin.vout }] : []
    }),
    [autoSelectedKeys, autoCoinByKey],
  )
  const autoSelectedTotalDuffs = useMemo(
    () => autoSelectedKeys.reduce((sum, key) => sum + (autoCoinByKey.get(key)?.satoshis ?? 0n), 0n),
    [autoSelectedKeys, autoCoinByKey],
  )
  const freshCleanAddress = useMemo(
    () => pickFreshCollateralTargetAddress(receiving, claimedAddresses, labelsByAddress),
    [receiving, claimedAddresses, labelsByAddress],
  )
  const autoCollateralAddress = freshCleanAddress
    ?? (autoTargetAddress !== '' ? autoTargetAddress : (fallbackCollateralTargetAddress(receiving) || null))

  useEffect(() => {
    if (
      !autoModalOpen
      || !autoNeedsCollateral
      || autoCollateralAddress == null
      || !isValidDashChangeAddress(autoCollateralAddress, network ?? undefined)
      || autoSelectedOutpoints.length === 0
      || typeof API.estimateFee !== 'function'
    ) {
      setAutoFeeDuffs(null)
      setAutoFeeEstimating(false)
      setAutoFeeError(null)
      return
    }
    let cancelled = false
    setAutoFeeEstimating(true)
    setAutoFeeError(null)
    void API.estimateFee(walletId, TransferOperation.CoreSend, {
      amountCredits: 0n,
      recipient: autoCollateralAddress.trim(),
      amountDuffs: autoRequiredDuffs,
      coreSource: { kind: 'outpoints', outpoints: autoSelectedOutpoints },
    })
      .then(quote => {
        if (!cancelled) setAutoFeeDuffs(quote.feeDuffs)
      })
      .catch(err => {
        if (!cancelled) {
          setAutoFeeDuffs(null)
          setAutoFeeError(getErrorMessage(err))
        }
      })
      .finally(() => {
        if (!cancelled) setAutoFeeEstimating(false)
      })
    return () => {
      cancelled = true
    }
  }, [autoModalOpen, autoNeedsCollateral, walletId, autoCollateralAddress, network, autoRequiredDuffs, autoSelectedOutpoints])

  useEffect(() => {
    if (autoModalOpen && !autoNeedsCollateral) {
      setAutoModalOpen(false)
      setAutoModalPassword('')
      setAutoModalPasswordInvalid(false)
      setAutoModalError(null)
    }
  }, [autoModalOpen, autoNeedsCollateral])

  useEffect(() => {
    if (
      !autoModalOpen
      || !autoNeedsCollateral
      || step < 1
      || addressesLoading
      || addressesError != null
      || freshCleanAddress != null
      || autoTargetAddress !== ''
      || autoDerivingRef.current
    ) {
      return
    }
    if (typeof API.addWalletAddress !== 'function') return
    let cancelled = false
    autoDerivingRef.current = true
    void API.addWalletAddress(walletId, false)
      .then(created => {
        if (!cancelled) {
          setAutoTargetAddress(created)
          invalidateAsyncCache('receiveAddress', walletId)
          void refreshAddresses(walletId)
        }
      })
      .catch(() => {})
      .finally(() => {
        autoDerivingRef.current = false
      })
    return () => {
      cancelled = true
    }
  }, [walletId, autoModalOpen, autoNeedsCollateral, step, addressesLoading, addressesError, freshCleanAddress, autoTargetAddress])

  const stepErrors = [null, validation.step1Error, validation.step2Error, validation.step3Error, null] as const
  const activeStepError = stepErrors[step] ?? null
  const registrationDto = validation.dto
  const registrationDtoKey = useMemo(
    () => (registrationDto == null ? null : JSON.stringify(registrationDto)),
    [registrationDto],
  )
  const fallbackPayoutAddresses = useMemo(
    () => [...receiving, ...change].map(item => item.address),
    [receiving, change],
  )
  const keyPreviewDto = useMemo(
    () => buildKeyPreviewRegistrationDto({
      draft,
      selectedCoin: validation.selectedCoin,
      defaultPayoutAddress,
      network,
      fallbackPayoutAddresses,
    }),
    [draft, validation.selectedCoin, defaultPayoutAddress, network, fallbackPayoutAddresses],
  )
  const keyPreviewDtoRef = useRef(keyPreviewDto)
  keyPreviewDtoRef.current = keyPreviewDto
  const keyPreviewKey = useMemo(
    () => keyPreviewRequestKey(keyPreviewDto),
    [keyPreviewDto],
  )
  const derivedPlatformNodeId = draft.type === 'Evo' ? wizardState.derivedPlatformNodeId : null

  useEffect(() => {
    if (draft.type !== 'Evo' || platformNodeIdMode !== 'wallet') return
    const walletNodeId = derivedPlatformNodeId ?? ''
    if (draft.platformNodeId !== walletNodeId) updateDraft({ platformNodeId: walletNodeId })
  }, [draft.type, draft.platformNodeId, platformNodeIdMode, derivedPlatformNodeId])
  const fundedFeeOptions = useMemo(
    () => fundedFeeAddressOptions(receiving, change, labelsByAddress, effectiveUtxos, registrationDto?.collateral ?? null),
    [receiving, change, labelsByAddress, effectiveUtxos, registrationDto],
  )
  const customFeeResult = useMemo(() => {
    // The custom-fee helper only rebuilds a registration over an existing
    // collateral; an internal one is built by the backend preview.
    if (draft.feeSourceMode !== 'address' || preview == null || registrationDto == null || registrationDto.collateral == null) {
      return { preview, error: null }
    }
    return buildCustomFeeProRegPreview({
      basePreview: preview,
      feeAddress: draft.feeSourceAddress,
      utxos: effectiveUtxos,
      collateral: registrationDto.collateral,
      coreFeeMultiplier,
      network,
    })
  }, [draft.feeSourceMode, draft.feeSourceAddress, preview, registrationDto, effectiveUtxos, coreFeeMultiplier, network])
  const effectivePreview = draft.feeSourceMode === 'address' ? customFeeResult.preview : preview
  const customFeeError = draft.feeSourceMode === 'address' ? customFeeResult.error : null
  const selectedCoinRef = useRef(validation.selectedCoin)
  selectedCoinRef.current = validation.selectedCoin
  const {
    collateralConfirmed,
    collateralConfirming,
    manualCollateralUnverified,
    collateralErrorWaiting,
    awaitingCollateralConfirmation,
    canBroadcast,
  } = resolveRegistrationBroadcastGate({
    selectedCoin: validation.selectedCoin,
    dto: registrationDto,
    preview: effectivePreview,
    customFeeError,
    previewLoading,
    previewRefreshing,
    previewError,
    broadcastError,
  })
  const prevCollateralConfirmedRef = useRef(collateralConfirmed)

  useEffect(() => {
    const wasConfirmed = prevCollateralConfirmedRef.current
    prevCollateralConfirmedRef.current = collateralConfirmed
    if (!wasConfirmed && collateralConfirmed) {
      setBroadcastError(null)
    }
  }, [collateralConfirmed])

  useEffect(() => {
    if (step !== 4 || registrationDto == null || result != null) {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewRefreshing(false)
      setPreviewError(null)
      previewLoadedKeyRef.current = null
      manualRetryRef.current = false
      return
    }
    let cancelled = false
    const isManualRetry = manualRetryRef.current
    manualRetryRef.current = false
    const sameDto = previewLoadedKeyRef.current === registrationDtoKey
    const isBackgroundRefresh = !isManualRetry && (
      (sameDto && previewDataRef.current != null)
      || isCollateralConfirmationError(previewErrorRef.current)
    )

    if (isBackgroundRefresh) {
      setPreviewRefreshing(true)
      setPreviewLoading(false)
    } else {
      if (!sameDto) {
        setPreview(null)
        previewLoadedKeyRef.current = null
      }
      setPreviewLoading(true)
      setPreviewRefreshing(false)
      setPreviewError(null)
    }

    void Promise.all([
      API.previewMasternodeRegistration(walletId, registrationDto),
      API.getPreferences().then(prefs => prefs.general.coreFeeMultiplier).catch(() => 1),
    ])
      .then(([res, multiplier]) => {
        if (!cancelled) {
          previewLoadedKeyRef.current = registrationDtoKey
          setCoreFeeMultiplier(multiplier)
          setPreview(res)
          setPreviewError(null)
          setBroadcastError(null)
          if (selectedCoinRef.current == null) retryUtxosRef.current()
        }
      })
      .catch(err => {
        if (!cancelled) {
          const message = getErrorMessage(err)
          if (!isCollateralConfirmationError(message) || !sameDto) {
            setPreview(null)
            previewLoadedKeyRef.current = null
          }
          setPreviewError(message)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPreviewLoading(false)
          setPreviewRefreshing(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [walletId, step, registrationDtoKey, result, previewNonce, collateralConfirming, walletDataRevision])

  useEffect(() => {
    if (result != null || step < 1 || (!collateralConfirming && !collateralErrorWaiting && !manualCollateralUnverified)) return
    const timer = setInterval(() => {
      retryUtxosRef.current()
      if (collateralErrorWaiting && step === 4) setPreviewNonce(n => n + 1)
    }, COLLATERAL_CONFIRMATION_POLL_MS)
    return () => clearInterval(timer)
  }, [result, step, collateralConfirming, collateralErrorWaiting, manualCollateralUnverified])

  const keyPreviewActive = step >= 1 && step < 4
  const keyPreviewReset = step < 1

  useEffect(() => {
    if (result != null || keyPreviewKey == null || keyPreviewReset) {
      setKeyPreview(null)
      setKeyPreviewLoading(false)
      setKeyPreviewError(null)
      keyPreviewScopeRef.current = null
      return
    }
    if (!keyPreviewActive) {
      setKeyPreviewLoading(false)
      return
    }
    const dto = keyPreviewDtoRef.current
    if (dto == null) return
    let cancelled = false
    const scope = `${walletId}:${keyPreviewKey}`
    const hasMatchingPreview = keyPreviewScopeRef.current === scope
      && keyPreviewDataRef.current != null
      && platformNodeIdErrorRef.current == null

    if (!hasMatchingPreview) {
      setKeyPreviewLoading(true)
      setKeyPreviewError(null)
    }

    const requestKeyPreview = async (): Promise<{ res: MasternodeRegistrationPreviewDto; nodeIdError: string | null }> => {
      try {
        return { res: await API.previewMasternodeRegistration(walletId, dto), nodeIdError: null }
      } catch (err) {
        const message = getErrorMessage(err)
        if (!shouldRetryKeyPreviewWithPlaceholderNodeId(dto, message)) throw err
        const res = await API.previewMasternodeRegistration(walletId, {
          ...dto,
          platformNodeId: KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
        })
        return { res: { ...res, platformNodeId: null }, nodeIdError: message }
      }
    }

    void requestKeyPreview()
      .then(({ res, nodeIdError }) => {
        if (!cancelled) {
          keyPreviewScopeRef.current = scope
          setKeyPreview(res)
          setKeyPreviewError(null)
          setPlatformNodeIdError(nodeIdError)
          if (dto.type === 'Evo') {
            updateWizardState(current => (
              current.derivedPlatformNodeId === res.platformNodeId
                ? current
                : { ...current, derivedPlatformNodeId: res.platformNodeId }
            ))
          }
        }
      })
      .catch(err => {
        if (!cancelled && !hasMatchingPreview) {
          setKeyPreview(null)
          setKeyPreviewError(getErrorMessage(err))
        }
      })
      .finally(() => {
        if (!cancelled) setKeyPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [walletId, keyPreviewActive, keyPreviewReset, result, keyPreviewKey, collateralConfirming, keyPreviewRetryNonce])

  useEffect(() => {
    const locked = autoLockedOutpointRef.current
    if (locked == null || result != null || step > 1) return
    const lockedKey = `${locked.txid}:${locked.vout}`
    if (resolvedCollateralSource === 'manual') {
      const parsedManual = parseOutpoint(`${draft.manualTxid.trim().toLowerCase()}:${draft.manualVout.trim()}`)
      if (parsedManual != null && `${parsedManual.txid}:${parsedManual.vout}` !== lockedKey) {
        releaseAutoLockedOutpoint()
      }
      return
    }
    if (activeCollateral !== lockedKey || draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION) {
      releaseAutoLockedOutpoint()
    }
  }, [
    step,
    result,
    resolvedCollateralSource,
    activeCollateral,
    draft.selectedCollateral,
    draft.manualTxid,
    draft.manualVout,
    draft.type,
  ])

  const handleStepSelect = (nextStep: number): void => {
    if (submitting || autoPreparing) return
    setBroadcastError(null)
    setPasswordInvalid(false)
    if (step === 1 && nextStep > 1 && autoNeedsCollateral) {
      autoModalNextStepRef.current = nextStep
      setAutoModalPassword('')
      setAutoModalPasswordInvalid(false)
      setAutoModalError(null)
      setAutoModalOpen(true)
      return
    }
    if (step === 1 && nextStep > 1 && validation.selectedCoin != null) {
      const coin = validation.selectedCoin
      if (!coin.isLocked) {
        autoLockedOutpointRef.current = { txid: coin.txid, vout: coin.vout }
      }
      void lockCollateralOutpoint(walletId, {
        txid: coin.txid,
        vout: coin.vout,
      }).then(() => retryUtxos()).catch(() => {})
    }
    updateWizardState(current => ({ ...current, active: true, step: nextStep }))
  }

  const handleResetForm = (): void => {
    if (submitting || autoPreparing) return
    releaseAutoLockedOutpoint()
    setAutoModalOpen(false)
    setAutoModalPassword('')
    setAutoModalPasswordInvalid(false)
    setAutoModalError(null)
    setAutoFeeDuffs(null)
    setAutoFeeError(null)
    setAutoTargetAddress('')
    autoDerivingRef.current = false
    portsEditedRef.current = false
    setPassword('')
    setPasswordInvalid(false)
    setBroadcastError(null)
    setPlatformNodeIdError(null)
    setPrepUtxoSnapshot(null)
    setCompletedCollateralAddress(null)
    const fresh = resetRegisterWizardDraft(walletId, network, true)
    wizardStateRef.current = fresh
    setWizardState(fresh)
  }

  const executeProRegBroadcast = async (pw: string): Promise<void> => {
    if (submittingRef.current || submitting || !canBroadcast || registrationDto == null || effectivePreview == null || pw.length === 0) return
    submittingRef.current = true
    setSubmitting(true)
    setPasswordInvalid(false)
    setBroadcastError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, pw)
      if (!valid) {
        setPasswordInvalid(true)
        return
      }
      const res = await API.signAndBroadcastMasternodeRegistration(walletId, effectivePreview.unsignedHex, pw)
      setPassword('')
      // An internal collateral is output 0 of the registration itself.
      const collateral = registrationDto.collateral ?? {txid: res.proTxHash, vout: 0}
      recordPendingMasternode(walletId, {
        proTxHash: res.proTxHash,
        type: registrationDto.type,
        collateralTxid: collateral.txid,
        collateralVout: collateral.vout,
        collateralAddress: registrationDto.collateral == null
          ? effectivePreview.collateralAddress
          : validation.selectedCoin?.address ?? null,
        serviceAddress: registrationDto.serviceAddress,
        payeeAddress: registrationDto.payoutAddress,
        ownerAddress: effectivePreview.ownerAddress,
        votingAddress: effectivePreview.votingAddress,
        operatorPublicKey: effectivePreview.operatorPublicKey,
        platformNodeId: effectivePreview.platformNodeId ?? registrationDto.platformNodeId,
        platformP2PPort: registrationDto.platformP2PPort,
        platformHttpPort: registrationDto.platformHttpPort,
        createdAt: Date.now(),
      })
      if (validation.selectedCoin != null) {
        await lockCollateralOutpoint(walletId, {
          txid: validation.selectedCoin.txid,
          vout: validation.selectedCoin.vout,
        }).catch(() => {})
      }
      autoLockedOutpointRef.current = null
      void refreshMasternodes(walletId)
      void refreshBalance(walletId)
      clearRegisterWizardDraft(walletId)
      setCompletedCollateralAddress(validation.selectedCoin?.address ?? null)
      setResult(res)
    } catch (err) {
      setBroadcastError(getErrorMessage(err))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const handleAutoCollateralSubmit = async (): Promise<void> => {
    const autoInsufficientForFee = autoFeeDuffs != null && autoSelectedTotalDuffs < autoRequiredDuffs + autoFeeDuffs
    const autoFeeBlocked = typeof API.estimateFee === 'function' && (autoFeeEstimating || autoFeeError != null || autoFeeDuffs == null || autoInsufficientForFee)
    if (autoPreparingRef.current || submittingRef.current || autoPreparing || submitting || !autoNeedsCollateral || autoFeeBlocked || autoModalPassword.length === 0) return
    if (autoSelectedOutpoints.length === 0) {
      setAutoModalError('No unlocked non-collateral coins available to create collateral.')
      return
    }
    const pw = autoModalPassword
    autoPreparingRef.current = true
    setAutoPreparing(true)
    setAutoModalPasswordInvalid(false)
    setAutoModalError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, pw)
      if (!valid) {
        setAutoModalPasswordInvalid(true)
        return
      }
      const addressNetwork = network ?? undefined
      let targetAddr = autoCollateralAddress?.trim() ?? ''
      if (targetAddr === '' || !isValidDashChangeAddress(targetAddr, addressNetwork)) {
        targetAddr = await API.addWalletAddress(walletId, false)
        setAutoTargetAddress(targetAddr)
        invalidateAsyncCache('receiveAddress', walletId)
        void refreshAddresses(walletId)
      }
      const sent = await API.sendTransaction(
        walletId,
        [{ address: targetAddr, amountDuffs: autoRequiredDuffs }],
        pw,
        { kind: 'outpoints', outpoints: autoSelectedOutpoints },
      )
      const invoiceSync = planCollateralInvoiceSync(targetAddr, defaultCollateralLabel(draft.type), autoRequiredDuffs, requests)
      if (invoiceSync.deleteRequestId != null) {
        await deleteReceiveRequest(walletId, invoiceSync.deleteRequestId).catch(() => {})
      }
      if (invoiceSync.createRequest != null) {
        await addReceiveRequest(
          walletId,
          targetAddr,
          invoiceSync.createRequest.label,
          invoiceSync.createRequest.amountDuffs,
          null,
          true,
        ).catch(() => {})
      }
      const refreshedUtxos = await API.getUtxos(walletId).catch(() => [])
      const createdOutpoint = resolveCreatedCollateralOutpoint(sent.txid, autoRequiredDuffs, refreshedUtxos)
      const { txid, vout } = parseOutpoint(createdOutpoint) ?? { txid: sent.txid, vout: 0 }
      await lockCollateralOutpoint(walletId, { txid, vout }).catch(() => {})
      autoLockedOutpointRef.current = { txid, vout }
      const lockedRefreshedUtxos = ensurePreparedCollateralUtxo(refreshedUtxos, {
        txid,
        vout,
        address: targetAddr,
        satoshis: autoRequiredDuffs,
      })
      if (lockedRefreshedUtxos.length > 0) setPrepUtxoSnapshot(lockedRefreshedUtxos)
      setAutoModalOpen(false)
      setAutoModalPassword('')
      setAutoModalPasswordInvalid(false)
      setAutoModalError(null)
      updateWizardState(current => ({
        ...current,
        active: true,
        step: autoModalNextStepRef.current,
        preparedOutpoint: createdOutpoint,
        preparedCoin: lockedRefreshedUtxos.find(u => `${u.txid}:${u.vout}` === createdOutpoint) ?? null,
        preparedAtRevision: walletDataRevision,
        draft: { ...current.draft, collateralSource: 'auto', selectedCollateral: createdOutpoint },
      }))
      invalidateAsyncCache('receiveAddress', walletId)
      retryUtxos()
      retryAddresses()
      void refreshBalance(walletId)
    } catch (err) {
      setAutoModalError(getErrorMessage(err))
    } finally {
      autoPreparingRef.current = false
      setAutoPreparing(false)
    }
  }

  const handleBroadcast = async (): Promise<void> => {
    if (submitting || autoPreparing || password.length === 0) return
    await executeProRegBroadcast(password)
  }

  const sharedStepProps = {
    draft,
    updateDraft,
    validation,
    network,
    defaultPayoutAddress,
    addressOptions,
    badgeFor,
    addressesLoading,
    addressesError,
    onRetryAddresses: retryAddresses,
  }

  const walletPlatformNodeIdBlocked = draft.type === 'Evo'
    && platformNodeIdMode === 'wallet'
    && derivedPlatformNodeId == null
    && platformNodeIdError != null

  const wizardSteps = [
    {
      label: REGISTER_WIZARD_STEPS[0].label,
      canAdvance: true,
      content: <RegisterStepNodeType draft={draft} updateDraft={updateDraft} />,
    },
    {
      label: REGISTER_WIZARD_STEPS[1].label,
      canAdvance: validation.step1Error == null,
      content: (
        <RegisterStepCollateral
          {...sharedStepProps}
          resolvedCollateralSource={resolvedCollateralSource}
          activeCollateral={activeCollateral}
          utxosLoading={utxosLoading}
          utxosError={utxosError}
          preparedOutpoint={preparedOutpoint}
          onRetryUtxos={retryUtxos}
          autoAuthorizeModal={{
            open: autoModalOpen && autoNeedsCollateral,
            type: draft.type,
            requiredDuffs: autoRequiredDuffs,
            targetAddress: autoCollateralAddress,
            selectedCount: autoSelectedOutpoints.length,
            selectedTotalDuffs: autoSelectedTotalDuffs,
            feeDuffs: autoFeeDuffs,
            feeEstimating: autoFeeEstimating,
            feeError: autoFeeError,
            password: autoModalPassword,
            passwordInvalid: autoModalPasswordInvalid,
            submitError: autoModalError,
            busy: autoPreparing,
            onPasswordChange: value => {
              setAutoModalPasswordInvalid(false)
              setAutoModalError(null)
              setAutoModalPassword(value)
            },
            onSubmit: () => { void handleAutoCollateralSubmit() },
            onClose: () => {
              if (autoPreparing) return
              setAutoModalOpen(false)
              setAutoModalPassword('')
              setAutoModalPasswordInvalid(false)
              setAutoModalError(null)
            },
          }}
          prepareSection={(
            <PrepareCollateralSection
              walletId={walletId}
              type={draft.type}
              network={network}
              utxos={effectiveUtxos}
              receiving={receiving}
              requests={requests}
              claimedAddresses={claimedAddresses}
              labelsByAddress={labelsByAddress}
              badgeFor={badgeFor}
              addressesLoading={addressesLoading}
              addressesError={addressesError}
              onRetryAddresses={retryAddresses}
              activeExactOutpoint={activeExactOutpoint}
              preparedOutpoint={preparedOutpoint}
              coinMode={prepCoinMode}
              onCoinModeChange={mode => updateWizardState(current => ({ ...current, prepCoinMode: mode }))}
              manualKeys={prepManualKeys}
              onManualKeysChange={updater => updateWizardState(current => ({
                ...current,
                prepManualKeys: typeof updater === 'function' ? updater(current.prepManualKeys) : updater,
              }))}
              utxosLoading={utxosLoading}
              utxosError={utxosError}
              onRetryUtxos={retryUtxos}
              onSelectExactOutpoint={outpoint => {
                if (autoLockedOutpointRef.current != null && `${autoLockedOutpointRef.current.txid}:${autoLockedOutpointRef.current.vout}` !== outpoint) {
                  releaseAutoLockedOutpoint()
                }
                updateDraft({ collateralSource: 'prepare', selectedCollateral: outpoint })
              }}
              onStartCombineMode={options => {
                if (options?.skipAutoUnlock) {
                  autoLockedOutpointRef.current = null
                } else {
                  releaseAutoLockedOutpoint()
                }
                updateDraft({ collateralSource: 'prepare', selectedCollateral: COMBINE_COLLATERAL_SELECTION })
              }}
              onAutoSelectCollateral={() => {
                if (wizardStateRef.current.draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION) {
                  updateDraft({ collateralSource: 'prepare', selectedCollateral: '' })
                }
              }}
              onPrepared={(outpoint, refreshedUtxos) => {
                if (refreshedUtxos.length > 0) setPrepUtxoSnapshot(refreshedUtxos)
                updateWizardState(current => ({
                  ...current,
                  active: true,
                  step: 2,
                  preparedOutpoint: outpoint,
                  preparedCoin: refreshedUtxos.find(u => `${u.txid}:${u.vout}` === outpoint) ?? null,
                  preparedAtRevision: walletDataRevision,
                  draft: { ...current.draft, collateralSource: 'prepare', selectedCollateral: outpoint },
                }))
                retryUtxos()
                retryAddresses()
              }}
            />
          )}
        />
      ),
    },
    {
      label: REGISTER_WIZARD_STEPS[2].label,
      canAdvance: validation.step2Error == null,
      content: (
        <RegisterStepAddresses
          {...sharedStepProps}
          keyPreview={keyPreview}
          keyPreviewLoading={keyPreviewLoading}
          keyPreviewError={keyPreviewError}
          autoCollateralAddress={autoNeedsCollateral ? autoCollateralAddress : null}
        />
      ),
    },
    {
      label: REGISTER_WIZARD_STEPS[3].label,
      canAdvance: validation.step3Error == null && !walletPlatformNodeIdBlocked,
      content: (
        <RegisterStepNetwork
          {...sharedStepProps}
          keyPreview={keyPreview}
          keyPreviewLoading={keyPreviewLoading}
          keyPreviewError={keyPreviewError}
          platformNodeIdMode={platformNodeIdMode}
          derivedPlatformNodeId={derivedPlatformNodeId}
          platformNodeIdLoading={keyPreviewLoading}
          platformNodeIdError={platformNodeIdError}
          onPlatformNodeIdChange={value => updateWizardState(current => ({
            ...current,
            active: true,
            platformNodeIdMode: 'external',
            draft: { ...current.draft, platformNodeId: value },
          }))}
          onUseWalletPlatformNodeId={() => {
            if (platformNodeIdError != null) setKeyPreviewRetryNonce(n => n + 1)
            updateWizardState(current => ({
              ...current,
              active: true,
              platformNodeIdMode: 'wallet',
              draft: { ...current.draft, platformNodeId: current.derivedPlatformNodeId ?? '' },
            }))
          }}
        />
      ),
    },
    {
      label: REGISTER_WIZARD_STEPS[4].label,
      content: (
        <RegisterStepReview
          {...sharedStepProps}
          activeCollateral={activeCollateral}
          preview={effectivePreview}
          keyPreview={keyPreview}
          previewLoading={previewLoading}
          previewRefreshing={previewRefreshing}
          previewError={previewError}
          customFeeError={customFeeError}
          fundedFeeOptions={fundedFeeOptions}
          onRetryPreview={() => {
            manualRetryRef.current = true
            retryUtxos()
            setPreviewNonce(n => n + 1)
          }}
          password={password}
          onPasswordChange={value => {
            setPasswordInvalid(false)
            setBroadcastError(null)
            setPassword(value)
          }}
          passwordInvalid={passwordInvalid}
          broadcastError={broadcastError}
          busy={submitting}
          onSubmit={() => { void handleBroadcast() }}
        />
      ),
    },
  ]

  const showResetAction = result == null && hasCustomRegisterWizardDraft(wizardState, network)
  const hideStep1AutoShortfallFooter = step === 1
    && resolvedCollateralSource === 'auto'
    && (validation.autoCollateralShortfallDuffs ?? 0n) > 0n
  const submitBusy = submitting

  return (
    <div className={'flex flex-col'}>
      <PageHeader
        title={REGISTER_WIZARD_COPY.pageTitle}
        subtitle={REGISTER_WIZARD_COPY.pageSubtitle}
        onBack={() => { if (!submitting && !autoPreparing) onBack() }}
        backLabel={REGISTER_WIZARD_COPY.backLabel}
        actions={showResetAction ? (
          <button
            type={'button'}
            disabled={submitting || autoPreparing}
            onClick={handleResetForm}
            className={REGISTER_WIZARD_PANEL_CLASSES.resetButton}
          >
            {REGISTER_WIZARD_COPY.resetForm}
          </button>
        ) : undefined}
      />

      {result != null ? (
        <div className={`w-full ${SURFACE_PANEL}`}>
          <RegisterWizardDone
            result={result}
            type={draft.type}
            network={network}
            collateralAddress={completedCollateralAddress}
            onViewNode={onOpenNode}
            onDone={onBack}
          />
        </div>
      ) : (
        <TransferWizard
          fullWidth
          variant={'panel'}
          steps={wizardSteps}
          currentStep={step}
          onStepChange={handleStepSelect}
          allowStepClick
          footerNotice={activeStepError != null && !hideStep1AutoShortfallFooter ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'px-1'}>
              {activeStepError}
            </Text>
          ) : undefined}
          submitLabel={submitting
            ? REGISTER_WIZARD_COPY.submitting
            : awaitingCollateralConfirmation
              ? REGISTER_WIZARD_COPY.submitAwaitingConfirmation
              : REGISTER_WIZARD_COPY.submit}
          submitDisabled={!canBroadcast || password.length === 0 || submitBusy}
          submitBusy={submitBusy}
          onSubmit={() => { void handleBroadcast() }}
        />
      )}
    </div>
  )
}
