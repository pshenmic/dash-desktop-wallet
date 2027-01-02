import { describe, expect, it, vi } from 'vitest'
import type { ListedUtxo, MasternodeDto, WalletAddressDto } from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { DISSOLVE_REGULAR_COPY } from '@renderer/constants/regularDissolve'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import type { ExecuteRegularDissolveDeps } from '@renderer/types/RegularDissolve'
import {
  calculateRegularDissolveNetDuffs,
  canDissolveRegularNode,
  dissolveRegularNodeDisabledReason,
  executeRegularDissolve,
  findCollateralUtxo,
  pickFreshReceivingAddress,
  regularCollateralAmountDuffs,
  regularDissolveWarningText,
} from '@renderer/utils/regularDissolve'

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'XcolAddr',
    serviceAddress: '1.2.3.4:9999',
    countryCode: 'US',
    payeeAddress: 'XpayAddr',
    ownerAddress: 'XownAddr',
    votingAddress: 'XvteAddr',
    operatorPublicKey: 'c'.repeat(96),
    ownerKeyIndex: 0,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 2_000_000,
    lastPaidTime: 1_750_000_000,
    registeredHeight: 1_900_000,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

function makeAddress(overrides: Partial<WalletAddressDto> = {}): WalletAddressDto {
  return {
    walletId: 'wallet-1',
    accountId: 0,
    address: 'Xaddr1',
    derivationPath: "m/44'/5'/0'/0/0",
    index: 0,
    isChange: 0,
    isUsed: false,
    balance: 0n,
    txCount: 0,
    label: null,
    usdBalance: null,
    ...overrides,
  }
}

function makeUtxo(overrides: Partial<ListedUtxo> = {}): ListedUtxo {
  return {
    txid: 'b'.repeat(64),
    vout: 0,
    satoshis: 1000n * DUFFS_PER_DASH,
    address: 'XcolAddr',
    height: 1_900_000,
    timestamp: null,
    confirmations: 100,
    isLocked: true,
    collateral: true,
    ...overrides,
  }
}

function makeDeps(overrides: Partial<ExecuteRegularDissolveDeps> = {}): ExecuteRegularDissolveDeps {
  return {
    verifyWalletPassword: vi.fn(async () => true),
    getUtxos: vi.fn(async () => [makeUtxo()]),
    setUtxoLocked: vi.fn(async () => {}),
    estimateFee: vi.fn(async () => ({
      feeCredits: null,
      feeDuffs: 226n,
      maxDuffs: 1000n * DUFFS_PER_DASH - 226n,
      maxPerTx: null,
      noteLimit: null,
    })),
    sendTransaction: vi.fn(async () => ({
      txid: 'd'.repeat(64),
      fee: 226n,
      amount: 1000n * DUFFS_PER_DASH - 226n,
      changeAddress: null,
      peersAcked: 1,
    })),
    recordPendingDissolve: vi.fn(),
    refreshAfterDissolve: vi.fn(),
    now: () => 1_750_000_000_000,
    ...overrides,
  }
}

describe('canDissolveRegularNode & dissolveRegularNodeDisabledReason', () => {
  const ownAddresses = new Set(['XcolAddr'])

  it('enables dissolution for an active solo node whose collateral address is in the wallet', () => {
    const node = makeNode()
    expect(canDissolveRegularNode(node, ownAddresses)).toBe(true)
    expect(dissolveRegularNodeDisabledReason(node, ownAddresses)).toBeUndefined()
  })

  it('enables dissolution for an active Evo solo node as well', () => {
    const node = makeNode({ type: 'Evo' })
    expect(canDissolveRegularNode(node, ownAddresses)).toBe(true)
  })

  it('disables dissolution for shared nodes with no solo disabled reason', () => {
    const node = makeNode({ isShared: true })
    expect(canDissolveRegularNode(node, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(node, ownAddresses)).toBeUndefined()
  })

  it('disables dissolution for REGISTERING, DISSOLVING, and DISSOLVED statuses with clear reasons', () => {
    const registering = makeNode({ status: 'REGISTERING' })
    expect(canDissolveRegularNode(registering, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(registering, ownAddresses)).toBe(NODE_DETAIL_COPY.pendingRegistrationSecondary)

    const dissolving = makeNode({ status: 'DISSOLVING' })
    expect(canDissolveRegularNode(dissolving, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(dissolving, ownAddresses)).toBe(DISSOLVE_REGULAR_COPY.pendingDissolutionReason)

    const dissolved = makeNode({ status: 'DISSOLVED' })
    expect(canDissolveRegularNode(dissolved, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(dissolved, ownAddresses)).toBe(NODE_DETAIL_COPY.dissolvedDisabledReason)
  })

  it('disables dissolution when collateral outpoint or address is missing', () => {
    const missingTxid = makeNode({ collateralTxid: null })
    expect(canDissolveRegularNode(missingTxid, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(missingTxid, ownAddresses)).toBe(DISSOLVE_REGULAR_COPY.collateralMissing)

    const missingVout = makeNode({ collateralVout: null })
    expect(canDissolveRegularNode(missingVout, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(missingVout, ownAddresses)).toBe(DISSOLVE_REGULAR_COPY.collateralMissing)

    const missingAddr = makeNode({ collateralAddress: null })
    expect(canDissolveRegularNode(missingAddr, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(missingAddr, ownAddresses)).toBe(DISSOLVE_REGULAR_COPY.collateralMissing)
  })

  it('disables dissolution when collateral address is not owned by this wallet', () => {
    const node = makeNode({ collateralAddress: 'XexternalAddr' })
    expect(canDissolveRegularNode(node, ownAddresses)).toBe(false)
    expect(dissolveRegularNodeDisabledReason(node, ownAddresses)).toBe(DISSOLVE_REGULAR_COPY.collateralNotInWallet)
  })
})

describe('pickFreshReceivingAddress', () => {
  it('prefers an unused, unclaimed, unlabeled receiving address', () => {
    const receiving = [
      makeAddress({ address: 'Xused', isUsed: true, txCount: 1 }),
      makeAddress({ address: 'Xclaimed', index: 1 }),
      makeAddress({ address: 'Xlabeled', index: 2, label: 'Savings' }),
      makeAddress({ address: 'XreqLabeled', index: 3 }),
      makeAddress({ address: 'Xfresh', index: 4 }),
    ]
    const claimed = new Set(['Xclaimed'])
    const labels = new Map([['XreqLabeled', 'Invoice #1']])
    expect(pickFreshReceivingAddress(receiving, claimed, labels)).toBe('Xfresh')
  })

  it('falls back to first unused address when all unused addresses are labeled or claimed', () => {
    const receiving = [
      makeAddress({ address: 'Xused', isUsed: true, txCount: 2 }),
      makeAddress({ address: 'XunusedLabeled', index: 1, label: 'Work' }),
      makeAddress({ address: 'XunusedClaimed', index: 2 }),
    ]
    expect(pickFreshReceivingAddress(receiving, new Set(['XunusedClaimed']))).toBe('XunusedLabeled')
  })

  it('falls back to the first receiving address when none are unused', () => {
    const receiving = [
      makeAddress({ address: 'XfirstUsed', isUsed: true, txCount: 3 }),
      makeAddress({ address: 'XsecondUsed', index: 1, balance: 500n }),
    ]
    expect(pickFreshReceivingAddress(receiving)).toBe('XfirstUsed')
  })

  it('returns empty string when there are no receiving addresses', () => {
    expect(pickFreshReceivingAddress([])).toBe('')
  })
})

describe('collateral & fee calculation helpers', () => {
  it('finds collateral UTXO case-insensitively by txid and vout', () => {
    const utxo = makeUtxo({ txid: 'AB'.repeat(32), vout: 1 })
    expect(findCollateralUtxo([utxo], 'ab'.repeat(32), 1)).toBe(utxo)
    expect(findCollateralUtxo([utxo], 'ab'.repeat(32), 0)).toBeNull()
    expect(findCollateralUtxo([utxo], null, 1)).toBeNull()
  })

  it('computes net duffs and handles missing values', () => {
    expect(calculateRegularDissolveNetDuffs(1000n * DUFFS_PER_DASH, 226n)).toBe(1000n * DUFFS_PER_DASH - 226n)
    expect(calculateRegularDissolveNetDuffs(null, 226n)).toBeNull()
    expect(calculateRegularDissolveNetDuffs(1000n * DUFFS_PER_DASH, null)).toBeNull()
  })

  it('resolves collateral amount from UTXO first, then node type', () => {
    expect(regularCollateralAmountDuffs(makeNode({ type: 'Regular' }), makeUtxo({ satoshis: 1000n * DUFFS_PER_DASH }))).toBe(1000n * DUFFS_PER_DASH)
    expect(regularCollateralAmountDuffs(makeNode({ type: 'Evo' }), null)).toBe(4000n * DUFFS_PER_DASH)
    expect(regularCollateralAmountDuffs(makeNode({ type: 'Unknown' }), null)).toBeNull()
  })

  it('formats warning text with collateral amount for Regular and Evo nodes', () => {
    expect(regularDissolveWarningText('Regular')).toContain('1,000 DASH')
    expect(regularDissolveWarningText('Evo')).toContain('4,000 DASH')
    expect(regularDissolveWarningText('Unknown')).toContain(DISSOLVE_REGULAR_COPY.defaultCollateralLabel)
  })
})

describe('executeRegularDissolve', () => {
  const baseInput = {
    walletId: 'wallet-1',
    proTxHash: 'a'.repeat(64),
    txid: 'b'.repeat(64),
    vout: 0,
    targetAddress: 'XfreshAddr',
    password: 'secret',
    fallbackFeeDuffs: 250n,
  }

  it('returns invalidPassword and does not touch UTXO lock when password verification fails', async () => {
    const deps = makeDeps({ verifyWalletPassword: vi.fn(async () => false) })
    const outcome = await executeRegularDissolve(baseInput, deps)

    expect(outcome).toEqual({ ok: false, invalidPassword: true })
    expect(deps.getUtxos).not.toHaveBeenCalled()
    expect(deps.setUtxoLocked).not.toHaveBeenCalled()
    expect(deps.estimateFee).not.toHaveBeenCalled()
    expect(deps.sendTransaction).not.toHaveBeenCalled()
    expect(deps.recordPendingDissolve).not.toHaveBeenCalled()
  })

  it('unlocks locked collateral, re-quotes fee, sends exact net amount, records pending dissolve, and refreshes', async () => {
    const deps = makeDeps()
    const outcome = await executeRegularDissolve(baseInput, deps)

    const expectedNet = 1000n * DUFFS_PER_DASH - 226n
    expect(outcome).toEqual({
      ok: true,
      result: {
        txid: 'd'.repeat(64),
        feeDuffs: 226n,
        netAmountDuffs: expectedNet,
        targetAddress: 'XfreshAddr',
        unlockedCollateral: true,
      },
    })
    expect(deps.setUtxoLocked).toHaveBeenCalledTimes(1)
    expect(deps.setUtxoLocked).toHaveBeenCalledWith('wallet-1', baseInput.txid, 0, false)
    expect(deps.estimateFee).toHaveBeenCalledWith('wallet-1', TransferOperation.CoreSend, {
      amountCredits: 0n,
      recipient: 'XfreshAddr',
      amountDuffs: 0n,
      coreSource: { kind: 'outpoints', outpoints: [{ txid: baseInput.txid, vout: 0 }] },
    })
    expect(deps.sendTransaction).toHaveBeenCalledWith(
      'wallet-1',
      [{ address: 'XfreshAddr', amountDuffs: expectedNet }],
      'secret',
      { kind: 'outpoints', outpoints: [{ txid: baseInput.txid, vout: 0 }] },
    )
    expect(deps.recordPendingDissolve).toHaveBeenCalledWith('wallet-1', {
      proTxHash: baseInput.proTxHash,
      txid: 'd'.repeat(64),
      createdAt: 1_750_000_000_000,
    })
    expect(deps.refreshAfterDissolve).toHaveBeenCalledWith('wallet-1')
  })

  it('restores collateral UTXO lock when sendTransaction fails after unlocking', async () => {
    const deps = makeDeps({
      sendTransaction: vi.fn(async () => {
        throw new Error('broadcast rejected')
      }),
    })

    await expect(executeRegularDissolve(baseInput, deps)).rejects.toThrow('broadcast rejected')
    expect(deps.setUtxoLocked).toHaveBeenNthCalledWith(1, 'wallet-1', baseInput.txid, 0, false)
    expect(deps.setUtxoLocked).toHaveBeenNthCalledWith(2, 'wallet-1', baseInput.txid, 0, true)
    expect(deps.recordPendingDissolve).not.toHaveBeenCalled()
    expect(deps.refreshAfterDissolve).not.toHaveBeenCalled()
  })

  it('does not lock or unlock when collateral UTXO is already unlocked', async () => {
    const deps = makeDeps({
      getUtxos: vi.fn(async () => [makeUtxo({ isLocked: false })]),
      sendTransaction: vi.fn(async () => {
        throw new Error('network down')
      }),
    })

    await expect(executeRegularDissolve(baseInput, deps)).rejects.toThrow('network down')
    expect(deps.setUtxoLocked).not.toHaveBeenCalled()
  })

  it('falls back to prior quoted fee when post-unlock estimateFee throws', async () => {
    const deps = makeDeps({
      estimateFee: vi.fn(async () => {
        throw new Error('quote failed')
      }),
    })
    const outcome = await executeRegularDissolve(baseInput, deps)
    const expectedNet = 1000n * DUFFS_PER_DASH - 250n
    expect(outcome).toEqual({
      ok: true,
      result: {
        txid: 'd'.repeat(64),
        feeDuffs: 250n,
        netAmountDuffs: expectedNet,
        targetAddress: 'XfreshAddr',
        unlockedCollateral: true,
      },
    })
    expect(deps.sendTransaction).toHaveBeenCalledWith(
      'wallet-1',
      [{ address: 'XfreshAddr', amountDuffs: expectedNet }],
      'secret',
      { kind: 'outpoints', outpoints: [{ txid: baseInput.txid, vout: 0 }] },
    )
  })

  it('throws and restores lock when collateral UTXO is missing or net amount is non-positive', async () => {
    const missingDeps = makeDeps({ getUtxos: vi.fn(async () => []) })
    await expect(executeRegularDissolve(baseInput, missingDeps)).rejects.toThrow(DISSOLVE_REGULAR_COPY.collateralUtxoNotFound)
    expect(missingDeps.setUtxoLocked).not.toHaveBeenCalled()

    const dustDeps = makeDeps({
      getUtxos: vi.fn(async () => [makeUtxo({ satoshis: 100n, isLocked: true })]),
    })
    await expect(executeRegularDissolve(baseInput, dustDeps)).rejects.toThrow(DISSOLVE_REGULAR_COPY.insufficientCollateral)
    expect(dustDeps.setUtxoLocked).toHaveBeenNthCalledWith(1, 'wallet-1', baseInput.txid, 0, false)
    expect(dustDeps.setUtxoLocked).toHaveBeenNthCalledWith(2, 'wallet-1', baseInput.txid, 0, true)
    expect(dustDeps.sendTransaction).not.toHaveBeenCalled()
  })
})
