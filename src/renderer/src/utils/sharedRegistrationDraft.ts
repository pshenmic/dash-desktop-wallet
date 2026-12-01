import type {
  PersistedSharedWizardState,
  SharedWizardDraft,
} from '@renderer/types/SharedRegistration'

const sharedWizardDrafts = new Map<string, PersistedSharedWizardState>()

export function createInitialSharedWizardDraft(): SharedWizardDraft {
  return {
    fundingMode: 'existing',
    selectedOutpoint: '',
    depositAddress: '',
    depositLabel: '',
    stakeAmountDash: '',
    coinSelectionMode: 'auto',
    manualCoinKeys: [],
    addressLayout: 'separate',
    ownerMode: 'wallet',
    customOwnerAddress: '',
    rewardMode: 'wallet',
    customRewardAddress: '',
    refundMode: 'wallet',
    customRefundAddress: '',
    consentTxHex: '',
    fundingTxHex: '',
  }
}

export function hasCustomSharedWizardDraft(
  state: Pick<PersistedSharedWizardState, 'step' | 'draft'>,
): boolean {
  if (state.step > 0) return true
  const initial = createInitialSharedWizardDraft()
  return (Object.keys(initial) as Array<keyof SharedWizardDraft>).some((key) => {
    const cur = state.draft[key]
    const init = initial[key]
    if (Array.isArray(cur) && Array.isArray(init)) {
      return cur.length !== init.length || cur.some((v, idx) => v !== init[idx])
    }
    return cur !== init
  })
}

export function getOrCreateSharedWizardState(
  walletId: string | undefined,
): PersistedSharedWizardState {
  if (!walletId) {
    return { active: false, step: 0, draft: createInitialSharedWizardDraft() }
  }
  const existing = sharedWizardDrafts.get(walletId)
  if (existing) {
    const clampedStep = Math.min(Math.max(existing.step, 0), 3)
    if (clampedStep === existing.step) return existing
    const clamped: PersistedSharedWizardState = { ...existing, step: clampedStep }
    sharedWizardDrafts.set(walletId, clamped)
    return clamped
  }
  const created: PersistedSharedWizardState = {
    active: false,
    step: 0,
    draft: createInitialSharedWizardDraft(),
  }
  sharedWizardDrafts.set(walletId, created)
  return created
}

export function saveSharedWizardState(
  walletId: string | undefined,
  state: PersistedSharedWizardState,
): void {
  if (!walletId) return
  sharedWizardDrafts.set(walletId, state)
}

export function setSharedWizardActive(
  walletId: string | undefined,
  active: boolean,
  step?: number,
): PersistedSharedWizardState {
  const current = getOrCreateSharedWizardState(walletId)
  const next: PersistedSharedWizardState = {
    ...current,
    active,
    step: step == null ? current.step : Math.min(Math.max(step, 0), 3),
  }
  saveSharedWizardState(walletId, next)
  return next
}

export function resetSharedWizardDraft(
  walletId: string | undefined,
  active = true,
): PersistedSharedWizardState {
  const next: PersistedSharedWizardState = {
    active,
    step: 0,
    draft: createInitialSharedWizardDraft(),
  }
  saveSharedWizardState(walletId, next)
  return next
}

export function clearSharedWizardDraft(walletId: string | undefined): void {
  if (!walletId) return
  sharedWizardDrafts.delete(walletId)
}
