import { useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type {
  MasternodeRegistrationPreviewDto,
  MasternodeRegistrationResult,
  SelectableUtxo,
} from '@renderer/api/types'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import PageHeader from '@renderer/components/ui/PageHeader'
import { COLLATERAL_CONFIRMATION_POLL_MS } from '@renderer/constants'
import {
  COMBINE_COLLATERAL_SELECTION,
  REGISTER_WIZARD_COPY,
  REGISTER_WIZARD_STEPS,
} from '@renderer/constants/masternodeRegistration'
import { CHIP_ACTION, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import { useWalletUtxos } from '@renderer/hooks/useWalletUtxos'
import type { CollateralPrepCoinMode } from '@renderer/types/MasternodeCollateralPrep'
import type {
  PersistedRegisterWizardState,
  RegisterWizardDraft,
  RegisterWizardProps,
} from '@renderer/types/MasternodeRegistrationWizard'
import { getErrorMessage } from '@renderer/utils/error'
import {
  buildKeyPreviewRegistrationDto,
  eligibleCollateralUtxos,
  isCollateralConfirmationError,
  isConfirmingUtxo,
  keyPreviewRequestKey,
  resolveCollateralSource,
  validateRegistrationWizard,
} from '@renderer/utils/masternodeActions'
import { lockCollateralOutpoint, unlockCollateralOutpoint } from '@renderer/utils/masternodeCollateralPrep'
import {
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
  const { step, draft } = wizardState
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [broadcastError, setBroadcastError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<MasternodeRegistrationResult | null>(null)
  const [completedCollateralAddress, setCompletedCollateralAddress] = useState<string | null>(null)
  const [preview, setPreview] = useState<MasternodeRegistrationPreviewDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewRefreshing, setPreviewRefreshing] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [keyPreview, setKeyPreview] = useState<MasternodeRegistrationPreviewDto | null>(null)
  const [keyPreviewLoading, setKeyPreviewLoading] = useState(false)
  const [keyPreviewError, setKeyPreviewError] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [coreFeeMultiplier, setCoreFeeMultiplier] = useState(1)
  const [preparedOutpoint, setPreparedOutpoint] = useState<string | null>(null)
  const [prepUtxoSnapshot, setPrepUtxoSnapshot] = useState<SelectableUtxo[] | null>(null)
  const [preparedCoin, setPreparedCoin] = useState<SelectableUtxo | null>(null)
  const [prepCoinMode, setPrepCoinMode] = useState<CollateralPrepCoinMode>('auto')
  const [prepManualKeys, setPrepManualKeys] = useState<string[] | null>(null)
  const prevNetworkRef = useRef(network)
  const portsEditedRef = useRef(false)
  const platformNodeIdEditedRef = useRef(draft.platformNodeId.trim() !== '')
  const autoLockedOutpointRef = useRef<{ txid: string; vout: number } | null>(null)
  const keyPreviewScopeRef = useRef<string | null>(null)
  const keyPreviewDataRef = useRef<MasternodeRegistrationPreviewDto | null>(null)
  keyPreviewDataRef.current = keyPreview
  const previewLoadedKeyRef = useRef<string | null>(null)
  const previewDataRef = useRef<MasternodeRegistrationPreviewDto | null>(null)
  previewDataRef.current = preview
  const previewErrorRef = useRef<string | null>(null)
  previewErrorRef.current = previewError
  const manualRetryRef = useRef(false)

  useEffect(() => {
    if (prepUtxoSnapshot == null && preparedCoin == null) return
    if (preparedOutpoint == null || utxos.some(u => `${u.txid}:${u.vout}` === preparedOutpoint)) {
      setPrepUtxoSnapshot(null)
      setPreparedCoin(null)
    }
  }, [utxos, prepUtxoSnapshot, preparedCoin, preparedOutpoint])

  const effectiveUtxos = useMemo(() => {
    const base = prepUtxoSnapshot ?? utxos
    if (preparedCoin != null && !base.some(u => u.txid === preparedCoin.txid && u.vout === preparedCoin.vout)) {
      return [preparedCoin, ...base]
    }
    return base
  }, [prepUtxoSnapshot, utxos, preparedCoin])

  const updateWizardState = (
    updater: (current: PersistedRegisterWizardState) => PersistedRegisterWizardState,
  ): void => {
    const next = updater(wizardStateRef.current)
    wizardStateRef.current = next
    setWizardState(next)
    saveRegisterWizardState(walletId, next)
  }

  const updateDraft = (patch: Partial<RegisterWizardDraft>): void => {
    if (patch.servicePort !== undefined || patch.platformP2PPort !== undefined || patch.platformHttpPort !== undefined) {
      portsEditedRef.current = true
    }
    updateWizardState(current => ({
      ...current,
      active: true,
      draft: { ...current.draft, ...patch },
    }))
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
  const activeExactOutpoint = useMemo(() => {
    if (draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION) return null
    const matched = draft.selectedCollateral !== ''
      ? collateralCoins.find(coin => `${coin.txid}:${coin.vout}` === draft.selectedCollateral) ?? null
      : null
    if (matched != null) return `${matched.txid}:${matched.vout}`
    if (draft.selectedCollateral !== '' && draft.selectedCollateral === preparedOutpoint) return null
    const fallback = collateralCoins[0] ?? null
    return fallback != null ? `${fallback.txid}:${fallback.vout}` : null
  }, [collateralCoins, draft.selectedCollateral, preparedOutpoint])
  const activeCollateral = activeExactOutpoint ?? (
    draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION ? COMBINE_COLLATERAL_SELECTION : ''
  )
  const resolvedCollateralSource = resolveCollateralSource(draft.collateralSource)

  const validation = useMemo(
    () => validateRegistrationWizard({ ...draft, selectedCollateral: activeCollateral }, collateralCoins, effectiveUtxos, network, defaultPayoutAddress),
    [draft, activeCollateral, collateralCoins, effectiveUtxos, network, defaultPayoutAddress],
  )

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
      preferWalletPlatformNodeId: !platformNodeIdEditedRef.current,
    }),
    [draft, validation.selectedCoin, defaultPayoutAddress, network, fallbackPayoutAddresses],
  )
  const keyPreviewDtoRef = useRef(keyPreviewDto)
  keyPreviewDtoRef.current = keyPreviewDto
  const keyPreviewKey = useMemo(
    () => keyPreviewRequestKey(keyPreviewDto),
    [keyPreviewDto],
  )
  const derivedPlatformNodeId = draft.type === 'Evo'
    ? (keyPreview?.platformNodeId ?? preview?.platformNodeId ?? null)
    : null

  useEffect(() => {
    if (draft.type === 'Evo' && !platformNodeIdEditedRef.current && derivedPlatformNodeId != null && draft.platformNodeId !== derivedPlatformNodeId) {
      updateDraft({ platformNodeId: derivedPlatformNodeId })
    }
  }, [draft.type, draft.platformNodeId, derivedPlatformNodeId])
  const fundedFeeOptions = useMemo(
    () => fundedFeeAddressOptions(receiving, change, labelsByAddress, effectiveUtxos, registrationDto?.collateral ?? null),
    [receiving, change, labelsByAddress, effectiveUtxos, registrationDto],
  )
  const customFeeResult = useMemo(() => {
    if (draft.feeSourceMode !== 'address' || preview == null || registrationDto == null) {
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
  const collateralConfirmed = validation.selectedCoin != null && !isConfirmingUtxo(validation.selectedCoin)
  const collateralConfirming = validation.selectedCoin != null && isConfirmingUtxo(validation.selectedCoin)
  const manualCollateralUnverified = validation.selectedCoin == null && registrationDto != null && preview != null
  const collateralErrorWaiting = isCollateralConfirmationError(previewError) || isCollateralConfirmationError(broadcastError)
  const awaitingCollateralConfirmation = collateralConfirming || collateralErrorWaiting || manualCollateralUnverified
  const showAuthorize = collateralConfirmed
    && registrationDto != null
    && effectivePreview != null
    && customFeeError == null
    && !previewLoading
    && previewError == null
    && !awaitingCollateralConfirmation
  const canBroadcast = showAuthorize && !previewRefreshing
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
  }, [walletId, step, registrationDtoKey, result, previewNonce, collateralConfirming])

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
    const hasMatchingPreview = keyPreviewScopeRef.current === scope && keyPreviewDataRef.current != null

    if (!hasMatchingPreview) {
      setKeyPreviewLoading(true)
      setKeyPreviewError(null)
    }

    void API.previewMasternodeRegistration(walletId, dto)
      .then(res => {
        if (!cancelled) {
          keyPreviewScopeRef.current = scope
          setKeyPreview(res)
          setKeyPreviewError(null)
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
  }, [walletId, keyPreviewActive, keyPreviewReset, result, keyPreviewKey, collateralConfirming])

  const releaseAutoLockedOutpoint = (): void => {
    const locked = autoLockedOutpointRef.current
    if (locked == null) return
    autoLockedOutpointRef.current = null
    void unlockCollateralOutpoint(walletId, locked).then(() => retryUtxosRef.current()).catch(() => {})
  }

  useEffect(() => {
    const locked = autoLockedOutpointRef.current
    if (locked == null || result != null || step > 1) return
    const lockedKey = `${locked.txid}:${locked.vout}`
    const matchesCurrent = resolvedCollateralSource === 'prepare'
      ? activeCollateral === lockedKey
      : `${draft.manualTxid.trim()}:${draft.manualVout.trim()}` === lockedKey
    if (!matchesCurrent || draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION) {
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
    if (submitting) return
    setBroadcastError(null)
    setPasswordInvalid(false)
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
    if (submitting) return
    releaseAutoLockedOutpoint()
    portsEditedRef.current = false
    platformNodeIdEditedRef.current = false
    setPassword('')
    setPasswordInvalid(false)
    setBroadcastError(null)
    setPreparedOutpoint(null)
    setPrepUtxoSnapshot(null)
    setPreparedCoin(null)
    setPrepCoinMode('auto')
    setPrepManualKeys(null)
    setCompletedCollateralAddress(null)
    const fresh = resetRegisterWizardDraft(walletId, network, true)
    wizardStateRef.current = fresh
    setWizardState(fresh)
  }

  const handleBroadcast = async (): Promise<void> => {
    if (submitting || !collateralConfirmed || !canBroadcast || registrationDto == null || effectivePreview == null || password.length === 0) return
    setSubmitting(true)
    setPasswordInvalid(false)
    setBroadcastError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        setPasswordInvalid(true)
        setSubmitting(false)
        return
      }
      const res = await API.signAndBroadcastMasternodeRegistration(walletId, effectivePreview.unsignedHex, password)
      setPassword('')
      recordPendingMasternode(walletId, {
        proTxHash: res.proTxHash,
        type: registrationDto.type,
        collateralTxid: registrationDto.collateral.txid,
        collateralVout: registrationDto.collateral.vout,
        collateralAddress: validation.selectedCoin?.address ?? null,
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
      setSubmitting(false)
    }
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
              onCoinModeChange={setPrepCoinMode}
              manualKeys={prepManualKeys}
              onManualKeysChange={setPrepManualKeys}
              utxosLoading={utxosLoading}
              utxosError={utxosError}
              onRetryUtxos={retryUtxos}
              onSelectExactOutpoint={outpoint => {
                if (autoLockedOutpointRef.current != null && `${autoLockedOutpointRef.current.txid}:${autoLockedOutpointRef.current.vout}` !== outpoint) {
                  releaseAutoLockedOutpoint()
                }
                updateDraft({ collateralSource: 'prepare', selectedCollateral: outpoint })
              }}
              onStartCombineMode={() => {
                autoLockedOutpointRef.current = null
                updateDraft({ collateralSource: 'prepare', selectedCollateral: COMBINE_COLLATERAL_SELECTION })
              }}
              onPrepared={(outpoint, refreshedUtxos) => {
                if (refreshedUtxos.length > 0) setPrepUtxoSnapshot(refreshedUtxos)
                const createdCoin = refreshedUtxos.find(u => `${u.txid}:${u.vout}` === outpoint) ?? null
                setPreparedCoin(createdCoin)
                setPreparedOutpoint(outpoint)
                setPrepCoinMode('auto')
                setPrepManualKeys(null)
                updateWizardState(current => ({
                  ...current,
                  active: true,
                  step: 2,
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
        />
      ),
    },
    {
      label: REGISTER_WIZARD_STEPS[3].label,
      canAdvance: validation.step3Error == null,
      content: (
        <RegisterStepNetwork
          {...sharedStepProps}
          derivedPlatformNodeId={derivedPlatformNodeId}
          platformNodeIdLoading={keyPreviewLoading}
          onPlatformNodeIdChange={value => {
            platformNodeIdEditedRef.current = true
            updateDraft({ platformNodeId: value })
          }}
          onUseWalletPlatformNodeId={() => {
            platformNodeIdEditedRef.current = false
            updateDraft({ platformNodeId: derivedPlatformNodeId ?? '' })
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
          canBroadcast={canBroadcast}
          onSubmit={() => { void handleBroadcast() }}
        />
      ),
    },
  ]

  const showResetAction = result == null && hasCustomRegisterWizardDraft(wizardState, network)

  return (
    <div className={'flex flex-col'}>
      <PageHeader
        title={REGISTER_WIZARD_COPY.pageTitle}
        subtitle={REGISTER_WIZARD_COPY.pageSubtitle}
        onBack={() => { if (!submitting) onBack() }}
        backLabel={REGISTER_WIZARD_COPY.backLabel}
        actions={showResetAction ? (
          <button
            type={'button'}
            disabled={submitting}
            onClick={handleResetForm}
            className={CHIP_ACTION}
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
          steps={wizardSteps}
          currentStep={step}
          onStepChange={handleStepSelect}
          allowStepClick
          footerNotice={activeStepError != null ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'mt-4 px-1'}>
              {activeStepError}
            </Text>
          ) : undefined}
          submitLabel={submitting
            ? REGISTER_WIZARD_COPY.submitting
            : awaitingCollateralConfirmation
              ? REGISTER_WIZARD_COPY.submitAwaitingConfirmation
              : REGISTER_WIZARD_COPY.submit}
          submitDisabled={!canBroadcast || password.length === 0 || submitting}
          submitBusy={submitting}
          onSubmit={() => { void handleBroadcast() }}
        />
      )}
    </div>
  )
}
