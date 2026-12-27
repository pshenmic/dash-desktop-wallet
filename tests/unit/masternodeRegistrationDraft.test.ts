import { beforeEach, describe, expect, it } from 'vitest'
import {
  applyRegisterWizardTypeChange,
  clearRegisterWizardDraft,
  createInitialRegisterDraft,
  createInitialRegisterWizardState,
  getOrCreateRegisterWizardState,
  hasCustomRegisterWizardDraft,
  reconcileRegisterDraftNetworkPorts,
  resetRegisterWizardDraft,
  saveRegisterWizardState,
  setRegisterWizardActive,
} from '@renderer/utils/masternodeRegistrationDraft'

describe('masternodeRegistrationDraft', () => {
  beforeEach(() => {
    clearRegisterWizardDraft('wallet-a')
    clearRegisterWizardDraft('wallet-b')
  })

  it('persists step, draft fields, and active state per wallet across route navigation', () => {
    const initial = getOrCreateRegisterWizardState('wallet-a', 'testnet')
    expect(initial.active).toBe(false)
    expect(initial.step).toBe(0)
    expect(initial.draft.collateralSource).toBe('auto')
    expect(initial.draft.payoutMode).toBe('wallet')
    expect(initial.draft.servicePort).toBe('19999')
    expect(hasCustomRegisterWizardDraft(initial, 'testnet')).toBe(false)

    setRegisterWizardActive('wallet-a', 'testnet', true)
    saveRegisterWizardState('wallet-a', {
      ...initial,
      active: true,
      step: 7,
      draft: {
        ...initial.draft,
        type: 'Evo',
        payoutAddress: 'yPayoutAddr',
      },
    })

    const restored = getOrCreateRegisterWizardState('wallet-a', 'testnet')
    expect(restored.active).toBe(true)
    expect(restored.step).toBe(4)
    expect(restored.draft.type).toBe('Evo')
    expect(restored.draft.payoutAddress).toBe('yPayoutAddr')
    expect(hasCustomRegisterWizardDraft(restored, 'testnet')).toBe(true)

    const otherWallet = getOrCreateRegisterWizardState('wallet-b', 'mainnet')
    expect(otherWallet.active).toBe(false)
    expect(otherWallet.draft.servicePort).toBe('9999')
    expect(otherWallet.draft.payoutAddress).toBe('')
  })

  it('pauses active navigation cleanly without losing draft, and clears on reset or broadcast', () => {
    const base = createInitialRegisterDraft('testnet')
    saveRegisterWizardState('wallet-a', {
      ...createInitialRegisterWizardState('testnet', true),
      step: 1,
      draft: { ...base, payoutAddress: 'ySaved' },
      platformNodeIdMode: 'external',
      derivedPlatformNodeId: 'de'.repeat(20),
      prepCoinMode: 'manual',
      prepManualKeys: [`${'b'.repeat(64)}:0`],
      preparedOutpoint: `${'c'.repeat(64)}:0`,
    })

    const paused = setRegisterWizardActive('wallet-a', 'testnet', false)
    expect(paused.active).toBe(false)
    expect(paused.step).toBe(1)
    expect(paused.draft.payoutAddress).toBe('ySaved')
    expect(paused.platformNodeIdMode).toBe('external')
    expect(paused.derivedPlatformNodeId).toBe('de'.repeat(20))
    expect(paused.prepCoinMode).toBe('manual')
    expect(paused.prepManualKeys).toEqual([`${'b'.repeat(64)}:0`])
    expect(paused.preparedOutpoint).toBe(`${'c'.repeat(64)}:0`)

    const reset = resetRegisterWizardDraft('wallet-a', 'testnet', true)
    expect(reset.active).toBe(true)
    expect(reset.step).toBe(0)
    expect(reset.draft.payoutAddress).toBe('')
    expect(reset).toEqual(createInitialRegisterWizardState('testnet', true))
    expect(hasCustomRegisterWizardDraft(reset, 'testnet')).toBe(false)

    clearRegisterWizardDraft('wallet-a')
    expect(getOrCreateRegisterWizardState('wallet-a', 'testnet')).toEqual(createInitialRegisterWizardState('testnet'))
  })

  it('creates clean session defaults for Platform Node ID mode and collateral preparation', () => {
    expect(createInitialRegisterWizardState('testnet')).toEqual({
      active: false,
      step: 0,
      draft: createInitialRegisterDraft('testnet'),
      platformNodeIdMode: 'wallet',
      derivedPlatformNodeId: null,
      prepCoinMode: 'auto',
      prepManualKeys: null,
      preparedOutpoint: null,
      preparedCoin: null,
      preparedAtRevision: null,
    })
    expect(getOrCreateRegisterWizardState(undefined, 'testnet')).toEqual(createInitialRegisterWizardState('testnet'))
  })

  it('clears prepared collateral, manual prep coins, and exact selection on a tier switch only', () => {
    const preparedOutpoint = `${'c'.repeat(64)}:0`
    const state = {
      ...createInitialRegisterWizardState('testnet', true),
      step: 1,
      draft: {
        ...createInitialRegisterDraft('testnet'),
        collateralSource: 'prepare' as const,
        selectedCollateral: preparedOutpoint,
        manualTxid: 'd'.repeat(64),
      },
      platformNodeIdMode: 'external' as const,
      derivedPlatformNodeId: 'de'.repeat(20),
      prepCoinMode: 'manual' as const,
      prepManualKeys: [`${'b'.repeat(64)}:0`],
      preparedOutpoint,
      preparedCoin: {
        txid: 'c'.repeat(64),
        vout: 0,
        address: 'yPrepared',
        satoshis: 100_000_000_000n,
        height: 0,
        timestamp: null,
        confirmations: 0,
        isLocked: true,
      },
      preparedAtRevision: 5,
    }

    expect(applyRegisterWizardTypeChange(state, 'Regular')).toBe(state)

    const switched = applyRegisterWizardTypeChange(state, 'Evo')
    expect(switched.draft.type).toBe('Evo')
    expect(switched.draft.selectedCollateral).toBe('')
    expect(switched.draft.collateralSource).toBe('prepare')
    expect(switched.draft.manualTxid).toBe('d'.repeat(64))
    expect(switched.prepCoinMode).toBe('auto')
    expect(switched.prepManualKeys).toBeNull()
    expect(switched.preparedOutpoint).toBeNull()
    expect(switched.preparedCoin).toBeNull()
    expect(switched.preparedAtRevision).toBeNull()
    expect(switched.step).toBe(1)
    expect(switched.platformNodeIdMode).toBe('external')
    expect(switched.derivedPlatformNodeId).toBe('de'.repeat(20))
  })

  it('reconciles default ports when network resolves from null to testnet without marking draft customized', () => {
    const beforeNetwork = getOrCreateRegisterWizardState('wallet-a', null)
    expect(beforeNetwork.draft.servicePort).toBe('9999')
    expect(beforeNetwork.draft.platformP2PPort).toBe('26656')
    expect(beforeNetwork.draft.platformHttpPort).toBe('443')

    const afterTestnet = getOrCreateRegisterWizardState('wallet-a', 'testnet')
    expect(afterTestnet.draft.servicePort).toBe('19999')
    expect(afterTestnet.draft.platformP2PPort).toBe('36656')
    expect(afterTestnet.draft.platformHttpPort).toBe('1443')
    expect(hasCustomRegisterWizardDraft(afterTestnet, 'testnet')).toBe(false)

    const customPortDraft = { ...createInitialRegisterDraft(null), servicePort: '20001' }
    const reconciled = reconcileRegisterDraftNetworkPorts(customPortDraft, 'testnet')
    expect(reconciled.servicePort).toBe('20001')
    expect(reconciled.platformP2PPort).toBe('36656')
    expect(reconciled.platformHttpPort).toBe('1443')
  })

  it('migrates legacy select-coins persisted draft collateralSource to prepare', () => {
    const legacyState = createInitialRegisterWizardState('testnet', true)
    saveRegisterWizardState('wallet-a', {
      ...legacyState,
      step: 1,
      draft: {
        ...legacyState.draft,
        collateralSource: 'select-coins' as unknown as typeof legacyState.draft.collateralSource,
      },
    })

    const restored = getOrCreateRegisterWizardState('wallet-a', 'testnet')
    expect(restored.draft.collateralSource).toBe('prepare')
    expect('selectedFundingOutpoints' in restored.draft).toBe(false)
  })
})
