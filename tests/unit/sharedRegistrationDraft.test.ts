import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearSharedWizardDraft,
  createInitialSharedWizardDraft,
  getOrCreateSharedWizardState,
  hasCustomSharedWizardDraft,
  resetSharedWizardDraft,
  saveSharedWizardState,
  setSharedWizardActive,
} from '@renderer/utils/sharedRegistrationDraft'

describe('sharedRegistrationDraft', () => {
  beforeEach(() => {
    clearSharedWizardDraft('wallet-a')
    clearSharedWizardDraft('wallet-b')
  })

  it('persists step, draft fields, and active state per wallet and clamps out-of-range steps', () => {
    const initial = getOrCreateSharedWizardState('wallet-a')
    expect(initial.active).toBe(false)
    expect(initial.step).toBe(0)
    expect(initial.draft.fundingMode).toBe('existing')
    expect(initial.draft.createMode).toBe('external')
    expect(initial.draft.addressLayout).toBe('separate')
    expect(initial.draft.pinnedWalletAddresses).toEqual({
      funding: null,
      owner: null,
      reward: null,
      refund: null,
    })
    expect(initial.draft.skippedSteps).toEqual([])
    expect(hasCustomSharedWizardDraft(initial)).toBe(false)

    setSharedWizardActive('wallet-a', true, 2, [0, 1])
    saveSharedWizardState('wallet-a', {
      active: true,
      step: 9,
      draft: {
        ...initial.draft,
        stakeAmountDash: '100',
        manualCoinKeys: ['tx0:0'],
      },
    })

    const restored = getOrCreateSharedWizardState('wallet-a')
    expect(restored.active).toBe(true)
    expect(restored.step).toBe(3)
    expect(restored.draft.stakeAmountDash).toBe('100')
    expect(restored.draft.manualCoinKeys).toEqual(['tx0:0'])
    expect(hasCustomSharedWizardDraft(restored)).toBe(true)

    const otherWallet = getOrCreateSharedWizardState('wallet-b')
    expect(otherWallet.active).toBe(false)
    expect(otherWallet.step).toBe(0)
    expect(otherWallet.draft.stakeAmountDash).toBe('')
  })

  it('pauses active navigation cleanly without losing draft, and clears on reset or completion', () => {
    const base = createInitialSharedWizardDraft()
    saveSharedWizardState('wallet-a', {
      active: true,
      step: 1,
      draft: { ...base, consentTxHex: 'deadbeef' },
    })

    const paused = setSharedWizardActive('wallet-a', false)
    expect(paused.active).toBe(false)
    expect(paused.step).toBe(1)
    expect(paused.draft.consentTxHex).toBe('deadbeef')

    const resumed = setSharedWizardActive('wallet-a', true, 3)
    expect(resumed.active).toBe(true)
    expect(resumed.step).toBe(3)

    const reset = resetSharedWizardDraft('wallet-a', true)
    expect(reset.active).toBe(true)
    expect(reset.step).toBe(0)
    expect(reset.draft.consentTxHex).toBe('')
    expect(hasCustomSharedWizardDraft(reset)).toBe(false)

    clearSharedWizardDraft('wallet-a')
    expect(getOrCreateSharedWizardState('wallet-a').active).toBe(false)
  })
})
