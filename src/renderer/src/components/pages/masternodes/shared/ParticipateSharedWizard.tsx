import { useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type {
  SharedRegistrationConsentResultDto,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationFundingResultDto,
} from '@renderer/api/types'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import PageHeader from '@renderer/components/ui/PageHeader'
import { SHARED_WIZARD_COPY, SHARED_WIZARD_STEPS } from '@renderer/constants/sharedRegistration'
import { CHIP_ACTION, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import {
  refreshImportedMasternodeKeys,
  refreshMasternodes,
  refreshUnmatchedImportedMasternodeKeys,
} from '@renderer/hooks/useMasternodes'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { useWalletUtxos } from '@renderer/hooks/useWalletUtxos'
import type {
  ParticipateSharedWizardProps,
  PersistedSharedWizardState,
  SharedPreviewViewState,
  SharedWizardDraft,
} from '@renderer/types/SharedRegistration'
import { getErrorMessage } from '@renderer/utils/error'
import {
  recordPendingPreRegistrationKey,
  recordPendingSharedRegistration,
} from '@renderer/utils/pendingSharedRegistrations'
import { allSharedFundingCoins } from '@renderer/utils/sharedPoolPrep'
import {
  canSignSharedStage,
  inspectSharedRegistrationHex,
  isPlausibleTxHex,
  normalizeSharedTxHex,
  resolveEffectiveSharedSignability,
} from '@renderer/utils/sharedRegistration'
import {
  clearSharedWizardDraft,
  getOrCreateSharedWizardState,
  hasCustomSharedWizardDraft,
  resetSharedWizardDraft,
  saveSharedWizardState,
} from '@renderer/utils/sharedRegistrationDraft'
import ManageMasternodeKeysModal from '../nodes/ManageMasternodeKeysModal'
import {
  SharedStepAddresses,
  SharedStepConsent,
  SharedStepFunding,
  SharedStepPrepareWallet,
  SharedWizardDone,
} from './SharedWizardSteps'

function useSharedTxPreview(
  walletId: string,
  network: 'mainnet' | 'testnet' | null,
  rawHex: string,
  stage: SharedRegistrationStage,
  walletAddresses: readonly { address: string }[],
  previewNonce: number,
  disabled: boolean,
): SharedPreviewViewState {
  const normalizedHex = useMemo(() => normalizeSharedTxHex(rawHex), [rawHex])
  const plausibleHex = useMemo(() => isPlausibleTxHex(normalizedHex), [normalizedHex])
  const [preview, setPreview] = useState<SharedRegistrationFundingPreviewDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  useEffect(() => {
    const requestId = ++requestIdRef.current
    if (disabled || normalizedHex === '') {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewError(null)
      return
    }
    if (!plausibleHex) {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewError(SHARED_WIZARD_COPY.invalidTxHexHint)
      return
    }

    setPreviewLoading(true)
    setPreviewError(null)
    void API.previewSharedMasternodeRegistration(walletId, normalizedHex)
      .then((res) => {
        if (requestId === requestIdRef.current) setPreview(res)
      })
      .catch((err) => {
        if (requestId === requestIdRef.current) {
          setPreview(null)
          setPreviewError(getErrorMessage(err))
        }
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setPreviewLoading(false)
      })
  }, [walletId, normalizedHex, plausibleHex, previewNonce, disabled])

  const inspection = useMemo(
    () => (plausibleHex && network != null ? inspectSharedRegistrationHex(normalizedHex, network) : null),
    [plausibleHex, normalizedHex, network],
  )
  const signability = useMemo(
    () => resolveEffectiveSharedSignability(preview, walletAddresses),
    [preview, walletAddresses],
  )
  const eligibility = useMemo(
    () => canSignSharedStage(preview, stage, signability, inspection),
    [preview, stage, signability, inspection],
  )

  return {
    normalizedHex,
    plausibleHex,
    preview,
    previewLoading,
    previewError,
    inspection,
    signability,
    eligibility,
  }
}

export default function ParticipateSharedWizard({
  walletId,
  requestedStage,
  onBack,
}: ParticipateSharedWizardProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const walletDataRevision = status?.walletDataRevision ?? 0
  const { utxos, loading: utxosLoading, error: utxosError, retry: retryUtxos } = useWalletUtxos(walletDataRevision)
  const {
    options: addressOptions,
    receiving,
    change,
    requests,
    claimedAddresses,
    labelsByAddress,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(walletId)

  const [wizardState, setWizardState] = useState<PersistedSharedWizardState>(
    () => getOrCreateSharedWizardState(walletId),
  )
  const wizardStateRef = useRef(wizardState)
  wizardStateRef.current = wizardState
  const { step, draft } = wizardState

  const [previewNonce, setPreviewNonce] = useState(0)
  const [consentPassword, setConsentPassword] = useState('')
  const [consentPasswordInvalid, setConsentPasswordInvalid] = useState(false)
  const [consentSignError, setConsentSignError] = useState<string | null>(null)
  const [consentSigning, setConsentSigning] = useState(false)
  const [consentResult, setConsentResult] = useState<SharedRegistrationConsentResultDto | null>(null)
  const [autoSwitchedNotice, setAutoSwitchedNotice] = useState(false)

  const [fundingPassword, setFundingPassword] = useState('')
  const [fundingPasswordInvalid, setFundingPasswordInvalid] = useState(false)
  const [fundingSignError, setFundingSignError] = useState<string | null>(null)
  const [fundingSigning, setFundingSigning] = useState(false)
  const [fundingResult, setFundingResult] = useState<SharedRegistrationFundingResultDto | null>(null)

  const [keysOpen, setKeysOpen] = useState(false)
  const manualConsentStayRef = useRef(false)

  useEffect(() => {
    if (requestedStage == null) return
    const targetStep = requestedStage === SharedRegistrationStage.Funding ? 3 : 2
    if (targetStep === 2) manualConsentStayRef.current = true
    updateWizardState(current => (
      current.step === targetStep ? current : { ...current, active: true, step: targetStep }
    ))
  }, [requestedStage])

  const updateWizardState = (
    updater: (current: PersistedSharedWizardState) => PersistedSharedWizardState,
  ): void => {
    const next = updater(wizardStateRef.current)
    wizardStateRef.current = next
    setWizardState(next)
    saveSharedWizardState(walletId, next)
  }

  const updateDraft = (patch: Partial<SharedWizardDraft>): void => {
    if ('consentTxHex' in patch) {
      manualConsentStayRef.current = false
      setAutoSwitchedNotice(false)
      setConsentSignError(null)
      setConsentResult(null)
    }
    if ('fundingTxHex' in patch) {
      setFundingSignError(null)
    }
    updateWizardState(current => ({
      ...current,
      active: true,
      draft: { ...current.draft, ...patch },
    }))
  }

  const walletAddresses = useMemo(() => [...receiving, ...change], [receiving, change])
  const allCoins = useMemo(() => allSharedFundingCoins(utxos), [utxos])
  const selectedCoin = useMemo(
    () => allCoins.find(option => option.outpoint === draft.selectedOutpoint)?.utxo ?? null,
    [allCoins, draft.selectedOutpoint],
  )

  const consentState = useSharedTxPreview(
    walletId,
    network,
    draft.consentTxHex,
    SharedRegistrationStage.Consent,
    walletAddresses,
    previewNonce,
    fundingResult != null,
  )
  const fundingState = useSharedTxPreview(
    walletId,
    network,
    draft.fundingTxHex,
    SharedRegistrationStage.Funding,
    walletAddresses,
    previewNonce,
    fundingResult != null,
  )

  useEffect(() => {
    if (
      step !== 2
      || manualConsentStayRef.current
      || consentResult != null
      || consentState.preview == null
      || consentState.inspection == null
      || !consentState.inspection.allSharesConsented
    ) {
      return
    }
    setAutoSwitchedNotice(true)
    updateWizardState(current => ({
      ...current,
      active: true,
      step: 3,
      draft: {
        ...current.draft,
        fundingTxHex: current.draft.consentTxHex,
      },
    }))
  }, [step, consentResult, consentState.preview, consentState.inspection])

  const busy = consentSigning || fundingSigning

  const handleStepChange = (nextStep: number): void => {
    if (busy) return
    if (nextStep === 2) manualConsentStayRef.current = true
    if (nextStep !== 3) setAutoSwitchedNotice(false)
    setConsentPasswordInvalid(false)
    setFundingPasswordInvalid(false)
    setConsentSignError(null)
    setFundingSignError(null)
    updateWizardState(current => ({ ...current, active: true, step: nextStep }))
  }

  const handleReset = (): void => {
    if (busy) return
    manualConsentStayRef.current = false
    setAutoSwitchedNotice(false)
    setConsentPassword('')
    setConsentPasswordInvalid(false)
    setConsentSignError(null)
    setConsentResult(null)
    setFundingPassword('')
    setFundingPasswordInvalid(false)
    setFundingSignError(null)
    setFundingResult(null)
    const fresh = resetSharedWizardDraft(walletId, true)
    wizardStateRef.current = fresh
    setWizardState(fresh)
  }

  const persistPendingEntry = (
    activeState: SharedPreviewViewState,
    nextStage: 'consent_signed' | 'funding_signed',
    signedInputs: number[] = [],
  ): void => {
    const activePreview = activeState.preview
    if (activePreview == null) return
    const ownedSet = new Set(
      activeState.signability.effectiveSignableShares.length > 0
        ? activeState.signability.effectiveSignableShares
        : activePreview.signableShares,
    )
    const ownedShares = activePreview.shares.filter(share => ownedSet.has(share.index))
    const ownedDuffs = ownedShares.reduce((sum, share) => sum + share.amountDuffs, 0n)
    const now = Date.now()
    recordPendingSharedRegistration(walletId, {
      consentHash: activePreview.consentHash,
      nodeType: activeState.inspection?.nodeType ?? 'Regular',
      serviceAddress: activeState.inspection?.serviceAddress ?? null,
      votingAddress: activeState.inspection?.votingAddress ?? '',
      operatorPublicKey: activeState.inspection?.operatorPublicKey ?? '',
      collateralDuffs: activePreview.collateralDuffs,
      ownedDuffs,
      ownedShareIndices: ownedShares.map(share => share.index),
      shares: activePreview.shares.map(share => ({
        ownerAddress: share.ownerAddress,
        amountDuffs: share.amountDuffs,
      })),
      stage: nextStage,
      signedInputs,
      createdAt: now,
      updatedAt: now,
    })
  }

  const canSignConsent = !consentSigning
    && !consentState.previewLoading
    && consentState.preview != null
    && consentState.eligibility.canSign
    && consentPassword.length > 0

  const handleSignConsent = async (): Promise<void> => {
    if (!canSignConsent || !consentState.plausibleHex || consentState.preview == null) return
    setConsentSigning(true)
    setConsentPasswordInvalid(false)
    setConsentSignError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, consentPassword)
      if (!valid) {
        setConsentPasswordInvalid(true)
        return
      }
      if (consentState.signability.walletDerivedOwnerAddresses.length > 0) {
        for (const address of consentState.signability.walletDerivedOwnerAddresses) {
          const { wif } = await API.exportKeyByAddress(walletId, address, consentPassword)
          await API.importMasternodeKey(walletId, 'owner', wif, consentPassword)
          recordPendingPreRegistrationKey(walletId, { role: 'owner', publicKey: address })
        }
        void Promise.all([
          refreshImportedMasternodeKeys(walletId),
          refreshUnmatchedImportedMasternodeKeys(walletId),
          refreshMasternodes(walletId),
        ]).catch(() => {})
      }
      const res = await API.signSharedMasternodeRegistrationConsent(
        walletId,
        consentState.normalizedHex,
        consentPassword,
      )
      persistPendingEntry(consentState, 'consent_signed')
      setConsentPassword('')
      setConsentResult(res)
    } catch (err) {
      setConsentSignError(getErrorMessage(err))
    } finally {
      setConsentSigning(false)
    }
  }

  const canSignFunding = !fundingSigning
    && !fundingState.previewLoading
    && fundingState.preview != null
    && fundingState.eligibility.canSign
    && fundingPassword.length > 0

  const handleSignFunding = async (): Promise<void> => {
    if (!canSignFunding || !fundingState.plausibleHex) return
    setFundingSigning(true)
    setFundingPasswordInvalid(false)
    setFundingSignError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, fundingPassword)
      if (!valid) {
        setFundingPasswordInvalid(true)
        return
      }
      const res = await API.signSharedMasternodeRegistrationFunding(
        walletId,
        fundingState.normalizedHex,
        fundingPassword,
      )
      persistPendingEntry(fundingState, 'funding_signed', res.signedInputs)
      setFundingPassword('')
      clearSharedWizardDraft(walletId)
      setFundingResult(res)
    } catch (err) {
      setFundingSignError(getErrorMessage(err))
    } finally {
      setFundingSigning(false)
    }
  }

  const pendingShareTargets = useMemo(() => {
    const activePreview = step === 3 ? fundingState.preview : consentState.preview
    return (activePreview?.shares ?? []).map(share => ({ index: share.index, ownerAddress: share.ownerAddress }))
  }, [step, fundingState.preview, consentState.preview])

  const wizardSteps = [
    {
      label: SHARED_WIZARD_STEPS[0].label,
      canAdvance: true,
      content: (
        <SharedStepPrepareWallet
          walletId={walletId}
          network={network}
          draft={draft}
          updateDraft={updateDraft}
          utxos={utxos}
          utxosLoading={utxosLoading}
          utxosError={utxosError}
          onRetryUtxos={retryUtxos}
          receiving={receiving}
          requests={requests}
          claimedAddresses={claimedAddresses}
          labelsByAddress={labelsByAddress}
          badgeFor={badgeFor}
          addressesLoading={addressesLoading}
          addressesError={addressesError}
          onRetryAddresses={retryAddresses}
          onSkipToSign={() => handleStepChange(2)}
          onPreparedOutpoint={(outpoint) => {
            updateWizardState(current => ({
              ...current,
              active: true,
              draft: {
                ...current.draft,
                fundingMode: 'existing',
                selectedOutpoint: outpoint,
                stakeAmountDash: '',
              },
            }))
          }}
        />
      ),
    },
    {
      label: SHARED_WIZARD_STEPS[1].label,
      canAdvance: true,
      content: (
        <SharedStepAddresses
          walletId={walletId}
          network={network}
          draft={draft}
          updateDraft={updateDraft}
          selectedCoin={selectedCoin}
          receiving={receiving}
          requests={requests}
          claimedAddresses={claimedAddresses}
          addressOptions={addressOptions}
          badgeFor={badgeFor}
          addressesLoading={addressesLoading}
          addressesError={addressesError}
          onRetryAddresses={retryAddresses}
        />
      ),
    },
    {
      label: SHARED_WIZARD_STEPS[2].label,
      canAdvance: true,
      content: (
        <SharedStepConsent
          draft={draft}
          updateDraft={updateDraft}
          state={consentState}
          autoSwitchedNotice={false}
          consentResult={consentResult}
          password={consentPassword}
          onPasswordChange={(value) => {
            setConsentPasswordInvalid(false)
            setConsentSignError(null)
            setConsentPassword(value)
          }}
          passwordInvalid={consentPasswordInvalid}
          signError={consentSignError}
          signing={consentSigning}
          canSignConsent={canSignConsent}
          onSignConsent={() => { void handleSignConsent() }}
          onOpenKeys={() => setKeysOpen(true)}
        />
      ),
    },
    {
      label: SHARED_WIZARD_STEPS[3].label,
      content: (
        <SharedStepFunding
          draft={draft}
          updateDraft={updateDraft}
          state={fundingState}
          autoSwitchedNotice={autoSwitchedNotice}
          password={fundingPassword}
          onPasswordChange={(value) => {
            setFundingPasswordInvalid(false)
            setFundingSignError(null)
            setFundingPassword(value)
          }}
          passwordInvalid={fundingPasswordInvalid}
          signError={fundingSignError}
          signing={fundingSigning}
          onSubmit={() => { void handleSignFunding() }}
          onOpenKeys={() => setKeysOpen(true)}
        />
      ),
    },
  ]

  const showReset = fundingResult == null && (hasCustomSharedWizardDraft(wizardState) || consentResult != null)

  return (
    <div className={'flex flex-col'}>
      <PageHeader
        title={SHARED_WIZARD_COPY.pageTitle}
        subtitle={SHARED_WIZARD_COPY.pageSubtitle}
        onBack={() => { if (!busy) onBack() }}
        backLabel={SHARED_WIZARD_COPY.backLabel}
        actions={showReset ? (
          <button
            type={'button'}
            disabled={busy}
            onClick={handleReset}
            className={CHIP_ACTION}
          >
            {SHARED_WIZARD_COPY.resetButton}
          </button>
        ) : undefined}
      />

      {fundingResult != null ? (
        <div className={`w-full ${SURFACE_PANEL}`}>
          <SharedWizardDone
            result={fundingResult}
            inspection={fundingState.inspection}
            onDone={onBack}
          />
        </div>
      ) : (
        <TransferWizard
          fullWidth
          steps={wizardSteps}
          currentStep={step}
          onStepChange={handleStepChange}
          allowStepClick
          allowAnyStepClick
          submitLabel={fundingSigning ? SHARED_WIZARD_COPY.signingFunding : SHARED_WIZARD_COPY.signFundingButton}
          submitDisabled={!canSignFunding}
          submitBusy={fundingSigning}
          onSubmit={() => { void handleSignFunding() }}
        />
      )}

      {keysOpen && (
        <ManageMasternodeKeysModal
          walletId={walletId}
          open={keysOpen}
          pendingShares={pendingShareTargets}
          onClose={() => {
            setKeysOpen(false)
            setPreviewNonce(n => n + 1)
          }}
        />
      )}
    </div>
  )
}
