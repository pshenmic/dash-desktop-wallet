import {describe, expect, it} from 'vitest'
import type {Masternode} from '../../src/main/src/types/Masternode'
import type {SharedStandbyBundle} from '../../src/main/src/types/MasternodeEnhancements'
import type {MasternodeIdentityInfo} from '../../src/main/src/types/MasternodeIdentity'
import {
  buildMasternodeRewardsSummary,
  chooseStandbyVariant,
  computeKeyRotationDiff,
  isValidProTxHash,
  normalizeProTxHash,
  normalizeWatchLabel,
  parseStandbyBundle,
  resolveWithdrawalDestination,
  runWithConcurrency,
  serializeStandbyBundle,
  standbyBundleFileName,
  summarizeWithdrawAllResults,
  totalRewardCredits,
} from '../../src/main/src/utils/masternodeWithdrawAll'

const HASH_A = 'a'.repeat(64)
const HASH_B = 'b'.repeat(64)
const HASH_C = 'c'.repeat(64)
const HASH_D = 'd'.repeat(64)
const OP_A = '1'.repeat(96)
const OP_B = '2'.repeat(96)

function evoNode(overrides: Partial<Masternode> = {}): Masternode {
  return {
    proTxHash: HASH_A,
    type: 'Evo',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'f'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'yCollat',
    serviceAddress: '1.2.3.4:19999',
    payeeAddress: 'yPayA',
    ownerAddress: 'yOwnA',
    votingAddress: 'yVoteA',
    operatorPublicKey: OP_A,
    ownerKeyIndex: 0,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: '3'.repeat(40),
    platformP2PPort: 36656,
    platformHttpPort: 1443,
    lastPaidBlock: 100,
    lastPaidTime: 1000,
    registeredHeight: 50,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

function ownerIdentity(overrides: Partial<MasternodeIdentityInfo> = {}): MasternodeIdentityInfo {
  return {
    proTxHash: HASH_A,
    role: 'owner',
    identifier: 'idA',
    usernames: [],
    keys: [{
      keyId: 1,
      purpose: 'TRANSFER',
      securityLevel: 'CRITICAL',
      keyType: 'ECDSA_SECP256K1',
      data: '02' + '0'.repeat(64),
      readOnly: false,
      disabledAt: null,
      contractBounds: null,
      totalBudget: null,
      expiresAt: null,
    }],
    balance: {amount: 50_000_000_000n, usdAmount: '0.0'},
    ...overrides,
  }
}

describe('masternodeWithdrawAll utils', () => {
  it('validates and normalizes ProTxHashes and watch labels', () => {
    expect(isValidProTxHash(HASH_A)).toBe(true)
    expect(isValidProTxHash(HASH_A.toUpperCase())).toBe(true)
    expect(isValidProTxHash('abc')).toBe(false)
    expect(normalizeProTxHash(` ${HASH_A.toUpperCase()} `)).toBe(HASH_A)
    expect(() => normalizeProTxHash('not-a-hash')).toThrow()
    expect(normalizeWatchLabel('  Node 1  ')).toBe('Node 1')
    expect(normalizeWatchLabel('   ')).toBeNull()
    expect(() => normalizeWatchLabel('x'.repeat(65))).toThrow()
  })

  it('builds rewards summary with candidate eligibility and skip reasons', () => {
    const nodes: Masternode[] = [
      evoNode({proTxHash: HASH_A, payeeAddress: 'yPayA'}),
      evoNode({proTxHash: HASH_B, payeeAddress: 'yPayB'}),
      evoNode({proTxHash: HASH_C, isShared: true}),
      evoNode({proTxHash: HASH_D, type: 'Regular'}),
    ]
    const identities: MasternodeIdentityInfo[] = [
      ownerIdentity({proTxHash: HASH_A, identifier: 'idA', balance: {amount: 100_000_000n, usdAmount: '0.0'}}),
      ownerIdentity({proTxHash: HASH_B, identifier: 'idB', balance: {amount: 200_000n, usdAmount: '0.0'}}),
    ]

    const summary = buildMasternodeRewardsSummary(nodes, identities, 500_000n, 1_000_000n)
    expect(summary.items).toHaveLength(3)
    expect(summary.withdrawableCount).toBe(1)
    expect(summary.totalCredits).toBe(100_200_000n)
    expect(summary.totalClaimableCredits).toBe(99_500_000n)
    expect(totalRewardCredits(summary.items)).toBe(100_200_000n)

    const [a, b, c] = summary.items
    expect(a.canWithdraw).toBe(true)
    expect(a.claimableCredits).toBe(99_500_000n)
    expect(b.canWithdraw).toBe(false)
    expect(b.skipReason).toBe('below_minimum')
    expect(c.canWithdraw).toBe(false)
    expect(c.skipReason).toBe('shared')
  })

  it('resolves destinations and summarizes partial batch failures', () => {
    expect(resolveWithdrawalDestination({payoutAddress: 'yPayA'}, {kind: 'payout'})).toBe('yPayA')
    expect(resolveWithdrawalDestination({payoutAddress: 'yPayA'}, {kind: 'address', address: ' yCustom '})).toBe('yCustom')
    expect(() => resolveWithdrawalDestination({payoutAddress: null}, {kind: 'payout'})).toThrow()

    const summary = summarizeWithdrawAllResults([
      {proTxHash: HASH_A, identityId: 'idA', status: 'sent', amountCredits: 5_000_000n, destinationAddress: 'yPayA', transitionHash: 'tx1', error: null, withdrawalId: 'w1'},
      {proTxHash: HASH_B, identityId: 'idB', status: 'failed', amountCredits: 4_000_000n, destinationAddress: 'yPayB', transitionHash: null, error: 'boom', withdrawalId: 'w2'},
      {proTxHash: HASH_C, identityId: 'idC', status: 'skipped', amountCredits: 0n, destinationAddress: '', transitionHash: null, error: 'missing', withdrawalId: null},
    ])
    expect(summary.sentCount).toBe(1)
    expect(summary.failedCount).toBe(1)
    expect(summary.skippedCount).toBe(1)
    expect(summary.totalWithdrawnCredits).toBe(5_000_000n)
  })

  it('runs bounded concurrency while preserving output order', async () => {
    let active = 0
    let peak = 0
    const out = await runWithConcurrency([1, 2, 3, 4, 5], 2, async value => {
      active++
      peak = Math.max(peak, active)
      await new Promise(resolve => setTimeout(resolve, 10))
      active--
      return value * 10
    })
    expect(out).toEqual([10, 20, 30, 40, 50])
    expect(peak).toBeLessThanOrEqual(2)
  })

  it('round-trips standby dissolve bundle JSON and selects variant by height', () => {
    const bundle: SharedStandbyBundle = {
      kind: 'dash-shared-standby-dissolve',
      version: 1,
      network: 'testnet',
      proTxHash: HASH_A,
      shareIndex: 0,
      shareCount: 2,
      earlyPeriodBlocks: 100,
      earlyPenaltyDuffs: 5_000_000_000n,
      feeDuffs: 1_500n,
      fullValidFrom: 1150,
      createdAt: 1700000000,
      fullTxHex: '01000a00',
      immediateTxHex: '01000a01',
    }
    const json = serializeStandbyBundle(bundle)
    const parsed = parseStandbyBundle(json, 'testnet')
    expect(parsed).toEqual(bundle)
    expect(() => parseStandbyBundle(json, 'mainnet')).toThrow(/mainnet/)
    expect(() => parseStandbyBundle('{bad')).toThrow()
    expect(standbyBundleFileName(HASH_A, 0)).toBe('standby-dissolve-aaaaaaaa-share1.json')
    expect(chooseStandbyVariant(bundle, 1100)).toBe('immediate')
    expect(chooseStandbyVariant(bundle, 1149)).toBe('full')
    expect(chooseStandbyVariant(bundle, 1100, 'full')).toBe('full')
    expect(chooseStandbyVariant({...bundle, immediateTxHex: null}, 1100)).toBe('full')
  })

  it('computes key rotation diffs and PoSe ban flag', () => {
    const current = evoNode()
    const keepDiff = computeKeyRotationDiff(
      current,
      {operator: {kind: 'keep'}, voting: {kind: 'keep'}, payoutAddress: null},
      {nextPayoutAddress: 'yPayA', nextOperatorPublicKey: OP_A, nextVotingAddress: 'yVoteA'},
    )
    expect(keepDiff).toEqual({
      operatorChanges: false,
      votingChanges: false,
      payoutChanges: false,
      causesPoseBan: false,
    })

    const rotateOpDiff = computeKeyRotationDiff(
      current,
      {operator: {kind: 'external', publicKey: OP_B}, voting: {kind: 'wallet'}, payoutAddress: 'yNewPay'},
      {nextPayoutAddress: 'yNewPay', nextOperatorPublicKey: OP_B, nextVotingAddress: 'yVoteB'},
    )
    expect(rotateOpDiff).toEqual({
      operatorChanges: true,
      votingChanges: true,
      payoutChanges: true,
      causesPoseBan: true,
    })
  })
})
