import type { Network } from '@renderer/api/types'
import {
  MAINNET_CORE_PORT,
  MAINNET_PLATFORM_HTTP_PORT,
  MAINNET_PLATFORM_P2P_PORT,
  TESTNET_DEFAULT_CORE_PORT,
  TESTNET_DEFAULT_PLATFORM_HTTP_PORT,
  TESTNET_DEFAULT_PLATFORM_P2P_PORT,
} from '@renderer/constants/masternodes'
import type {
  MasternodeType,
  PersistedRegisterWizardState,
  RegisterWizardDraft,
} from '@renderer/types/MasternodeRegistrationWizard'

const registerWizardDrafts = new Map<string, PersistedRegisterWizardState>()
const uninitializedNetworkDrafts = new Set<string>()

function defaultPortsForNetwork(network: Network | null): Pick<RegisterWizardDraft, 'servicePort' | 'platformP2PPort' | 'platformHttpPort'> {
  const isTestnet = network === 'testnet'
  return {
    servicePort: String(isTestnet ? TESTNET_DEFAULT_CORE_PORT : MAINNET_CORE_PORT),
    platformP2PPort: String(isTestnet ? TESTNET_DEFAULT_PLATFORM_P2P_PORT : MAINNET_PLATFORM_P2P_PORT),
    platformHttpPort: String(isTestnet ? TESTNET_DEFAULT_PLATFORM_HTTP_PORT : MAINNET_PLATFORM_HTTP_PORT),
  }
}

export function reconcileRegisterDraftNetworkPorts(
  draft: RegisterWizardDraft,
  network: Network | null,
): RegisterWizardDraft {
  if (network == null) return draft
  const nullDefaults = defaultPortsForNetwork(null)
  const targetDefaults = defaultPortsForNetwork(network)
  let changed = false
  const next = { ...draft }
  if (draft.servicePort === nullDefaults.servicePort && draft.servicePort !== targetDefaults.servicePort) {
    next.servicePort = targetDefaults.servicePort
    changed = true
  }
  if (draft.platformP2PPort === nullDefaults.platformP2PPort && draft.platformP2PPort !== targetDefaults.platformP2PPort) {
    next.platformP2PPort = targetDefaults.platformP2PPort
    changed = true
  }
  if (draft.platformHttpPort === nullDefaults.platformHttpPort && draft.platformHttpPort !== targetDefaults.platformHttpPort) {
    next.platformHttpPort = targetDefaults.platformHttpPort
    changed = true
  }
  return changed ? next : draft
}

export function createInitialRegisterDraft(network: Network | null): RegisterWizardDraft {
  return {
    type: 'Regular',
    collateralSource: 'auto',
    selectedCollateral: '',
    selectedFundingOutpoints: [],
    manualTxid: '',
    manualVout: '0',
    feeSourceMode: 'auto',
    feeSourceAddress: '',
    payoutMode: 'wallet',
    payoutAddress: '',
    ownerMode: 'wallet',
    ownerAddress: '',
    votingMode: 'wallet',
    votingAddress: '',
    operatorMode: 'wallet',
    operatorPublicKey: '',
    operatorRewardPercent: '0',
    operatorPayoutAddress: '',
    serviceMode: 'later',
    serviceIp: '',
    ...defaultPortsForNetwork(network),
    platformNodeId: '',
  }
}

export function createInitialRegisterWizardState(
  network: Network | null,
  active = false,
): PersistedRegisterWizardState {
  return {
    active,
    step: 0,
    draft: createInitialRegisterDraft(network),
    platformNodeIdMode: 'wallet',
    derivedPlatformNodeId: null,
    prepCoinMode: 'auto',
    prepManualKeys: null,
    preparedOutpoint: null,
    preparedCoin: null,
    preparedAtRevision: null,
  }
}

export function applyRegisterWizardTypeChange(
  state: PersistedRegisterWizardState,
  type: MasternodeType,
): PersistedRegisterWizardState {
  if (state.draft.type === type) return state
  return {
    ...state,
    draft: { ...state.draft, type, selectedCollateral: '', selectedFundingOutpoints: [] },
    prepCoinMode: 'auto',
    prepManualKeys: null,
    preparedOutpoint: null,
    preparedCoin: null,
    preparedAtRevision: null,
  }
}

function draftFieldChanged<K extends keyof RegisterWizardDraft>(
  current: RegisterWizardDraft[K],
  initial: RegisterWizardDraft[K],
): boolean {
  if (Array.isArray(current) && Array.isArray(initial)) {
    return current.length !== initial.length || current.some((item, idx) => item !== initial[idx])
  }
  return current !== initial
}

export function hasCustomRegisterWizardDraft(
  state: Pick<PersistedRegisterWizardState, 'step' | 'draft'>,
  network: Network | null,
): boolean {
  if (state.step > 0) return true
  const initial = createInitialRegisterDraft(network)
  return (Object.keys(initial) as Array<keyof RegisterWizardDraft>).some(
    key => draftFieldChanged(state.draft[key], initial[key]),
  )
}

export function getOrCreateRegisterWizardState(
  walletId: string | undefined,
  network: Network | null,
): PersistedRegisterWizardState {
  if (!walletId) {
    return createInitialRegisterWizardState(network)
  }
  const existing = registerWizardDrafts.get(walletId)
  if (existing) {
    const clampedStep = Math.min(Math.max(existing.step, 0), 4)
    const shouldReconcilePorts = network != null && uninitializedNetworkDrafts.has(walletId)
    if (shouldReconcilePorts) uninitializedNetworkDrafts.delete(walletId)
    const reconciledDraft = shouldReconcilePorts
      ? reconcileRegisterDraftNetworkPorts(existing.draft, network)
      : existing.draft
    if (
      existing.draft.payoutMode != null
      && Array.isArray(existing.draft.selectedFundingOutpoints)
      && clampedStep === existing.step
      && reconciledDraft === existing.draft
    ) {
      return existing
    }
    const migrated: PersistedRegisterWizardState = {
      ...existing,
      step: clampedStep,
      draft: {
        ...reconciledDraft,
        payoutMode: existing.draft.payoutMode ?? (existing.draft.payoutAddress.trim() !== '' ? 'external' : 'wallet'),
        selectedFundingOutpoints: Array.isArray(existing.draft.selectedFundingOutpoints)
          ? existing.draft.selectedFundingOutpoints
          : [],
      },
    }
    registerWizardDrafts.set(walletId, migrated)
    return migrated
  }
  const created = createInitialRegisterWizardState(network)
  if (network == null) uninitializedNetworkDrafts.add(walletId)
  else uninitializedNetworkDrafts.delete(walletId)
  registerWizardDrafts.set(walletId, created)
  return created
}

export function saveRegisterWizardState(
  walletId: string | undefined,
  state: PersistedRegisterWizardState,
): void {
  if (!walletId) return
  const existing = registerWizardDrafts.get(walletId)
  if (
    existing != null
    && uninitializedNetworkDrafts.has(walletId)
    && (
      state.draft.servicePort !== existing.draft.servicePort
      || state.draft.platformP2PPort !== existing.draft.platformP2PPort
      || state.draft.platformHttpPort !== existing.draft.platformHttpPort
    )
  ) {
    uninitializedNetworkDrafts.delete(walletId)
  }
  registerWizardDrafts.set(walletId, state)
}

export function setRegisterWizardActive(
  walletId: string | undefined,
  network: Network | null,
  active: boolean,
): PersistedRegisterWizardState {
  const current = getOrCreateRegisterWizardState(walletId, network)
  const next: PersistedRegisterWizardState = { ...current, active }
  saveRegisterWizardState(walletId, next)
  return next
}

export function resetRegisterWizardDraft(
  walletId: string | undefined,
  network: Network | null,
  active = true,
): PersistedRegisterWizardState {
  if (walletId) {
    if (network == null) uninitializedNetworkDrafts.add(walletId)
    else uninitializedNetworkDrafts.delete(walletId)
  }
  const next = createInitialRegisterWizardState(network, active)
  if (walletId) registerWizardDrafts.set(walletId, next)
  return next
}

export function clearRegisterWizardDraft(walletId: string | undefined): void {
  if (!walletId) return
  uninitializedNetworkDrafts.delete(walletId)
  registerWizardDrafts.delete(walletId)
}
