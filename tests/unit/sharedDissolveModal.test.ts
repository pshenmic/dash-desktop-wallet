import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MasternodeDto, MasternodeHistoryDto, Transaction } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  MASTERNODE_STATUS_PILL_CLASSES,
  PENDING_DISSOLVE_TTL_MS,
  REGISTERING_MASTERNODE_STATUS,
} from '@renderer/constants/masternodes'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import {
  canRevokeNode,
  canUpdateNodeRegistrar,
  canUpdateNodeService,
  isActiveMasternode,
  isBannedMasternode,
  masternodeStatus,
  masternodeStatusPillClass,
  revokeNodeDisabledReason,
  updateRegistrarDisabledReason,
  updateServiceDisabledReason,
} from '@renderer/utils/masternodeNodes'
import {
  applyPendingDissolves,
  canDissolveSharedNode,
  dissolveSharedNodeDisabledReason,
  findPendingDissolve,
  isCollateralSpentInTransactions,
  isHistoryDissolved,
  prunePendingDissolves,
  readPendingDissolves,
  recordPendingDissolve,
  resolveActingShare,
  signableShareActors,
} from '@renderer/utils/sharedDissolve'

const PRO_TX_HASH = '58842219'.repeat(8)
const TXID = 'ab'.repeat(32)
const WALLET_ID = 'wallet-test-dissolve'

function makeSharedNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: PRO_TX_HASH,
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'aa'.repeat(32),
    collateralVout: 0,
    collateralAddress: null,
    serviceAddress: '198.51.100.10:19999',
    countryCode: null,
    payeeAddress: null,
    ownerAddress: null,
    votingAddress: 'yVotingAddress1',
    operatorPublicKey: 'ab'.repeat(48),
    ownerKeyIndex: null,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 1000,
    lastPaidTime: 1700000000,
    registeredHeight: 900,
    isShared: true,
    shares: [
      { ownerAddress: 'yShareOne', amountDuffs: 600_00000000n, keyIndex: 0, imported: false, canSign: true },
      { ownerAddress: 'yShareTwo', amountDuffs: 400_00000000n, keyIndex: null, imported: false, canSign: false },
    ],
    ...overrides,
  }
}

function installMemoryStorage(): void {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
  })
}

describe('shared masternode dissolve helpers', () => {
  beforeEach(() => {
    installMemoryStorage()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('orders signable actors identically to backend signableShares and picks the first', () => {
    const node = makeSharedNode({
      shares: [
        { ownerAddress: 'yWatchOnly', amountDuffs: 250_00000000n, keyIndex: null, imported: true, canSign: false },
        { ownerAddress: 'yImported', amountDuffs: 250_00000000n, keyIndex: null, imported: true, canSign: true },
        { ownerAddress: 'yDerived', amountDuffs: 250_00000000n, keyIndex: 0, imported: false, canSign: true },
        { ownerAddress: 'yWalletChain', amountDuffs: 250_00000000n, keyIndex: null, imported: false, canSign: false },
      ],
    })
    const walletAddresses = new Set(['yWalletChain'])

    expect(signableShareActors(node, walletAddresses)).toEqual([
      { actorIndex: 1, ownerAddress: 'yImported', amountDuffs: 250_00000000n, ratio: 0.25, origin: 'imported' },
      { actorIndex: 2, ownerAddress: 'yDerived', amountDuffs: 250_00000000n, ratio: 0.25, origin: 'wallet' },
      { actorIndex: 3, ownerAddress: 'yWalletChain', amountDuffs: 250_00000000n, ratio: 0.25, origin: 'wallet' },
    ])
    expect(resolveActingShare(node, walletAddresses)?.actorIndex).toBe(1)
  })

  it('allows dissolving indexed signable nodes and unindexed RPC shared nodes while blocking others', () => {
    const signable = makeSharedNode()
    expect(canDissolveSharedNode(signable)).toBe(true)
    expect(dissolveSharedNodeDisabledReason(signable)).toBeUndefined()

    const unindexedRpc = makeSharedNode({ shares: null })
    expect(canDissolveSharedNode(unindexedRpc)).toBe(true)
    expect(dissolveSharedNodeDisabledReason(unindexedRpc)).toBeUndefined()
    expect(resolveActingShare(unindexedRpc)).toBeNull()

    const solo = makeSharedNode({ isShared: false, shares: null })
    expect(canDissolveSharedNode(solo)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(solo)).toBeUndefined()

    const registering = makeSharedNode({ status: REGISTERING_MASTERNODE_STATUS })
    expect(canDissolveSharedNode(registering)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(registering)).toBe(NODE_DETAIL_COPY.pendingRegistrationSecondary)

    const dissolving = makeSharedNode({ status: DISSOLVING_MASTERNODE_STATUS })
    expect(canDissolveSharedNode(dissolving)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(dissolving)).toBe(DISSOLVE_SHARED_COPY.pendingDissolutionReason)
    expect(canUpdateNodeService(dissolving)).toBe(false)
    expect(updateServiceDisabledReason(dissolving)).toBe(NODE_DETAIL_COPY.pendingDissolutionSecondary)

    const watchOnly = makeSharedNode({
      shares: [
        { ownerAddress: 'yWatchOnly', amountDuffs: 1000_00000000n, keyIndex: null, imported: true, canSign: false },
      ],
    })
    expect(canDissolveSharedNode(watchOnly)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(watchOnly)).toBe(DISSOLVE_SHARED_COPY.shareOwnerKeyRequired)
  })

  it('tracks pending dissolutions until the node leaves backendNodes or TTL expires', () => {
    const now = 1_700_000_000_000
    const node = makeSharedNode()
    const other = makeSharedNode({ proTxHash: '11'.repeat(32) })

    recordPendingDissolve(WALLET_ID, { proTxHash: PRO_TX_HASH, txid: TXID, createdAt: now })
    expect(readPendingDissolves(WALLET_ID, now)).toEqual([
      { proTxHash: PRO_TX_HASH, txid: TXID, createdAt: now },
    ])
    expect(findPendingDissolve(WALLET_ID, PRO_TX_HASH.toUpperCase(), now)?.txid).toBe(TXID)

    const overlaid = applyPendingDissolves([node, other], readPendingDissolves(WALLET_ID, now), now)
    expect(overlaid.map(n => n.status)).toEqual([DISSOLVING_MASTERNODE_STATUS, 'ENABLED'])

    prunePendingDissolves(WALLET_ID, [node, other], now + 1000)
    expect(readPendingDissolves(WALLET_ID, now + 1000)).toHaveLength(1)

    prunePendingDissolves(WALLET_ID, [other], now + 2000)
    expect(readPendingDissolves(WALLET_ID, now + 2000)).toEqual([])

    recordPendingDissolve(WALLET_ID, { proTxHash: PRO_TX_HASH, txid: TXID, createdAt: now })
    expect(readPendingDissolves(WALLET_ID, now + PENDING_DISSOLVE_TTL_MS)).toEqual([])
  })

  it('classifies Dissolving and Dissolved status pills without treating them as Active or Banned', () => {
    expect(masternodeStatus(DISSOLVING_MASTERNODE_STATUS).label).toBe('Dissolving')
    expect(masternodeStatusPillClass(DISSOLVING_MASTERNODE_STATUS)).toBe(MASTERNODE_STATUS_PILL_CLASSES[DISSOLVING_MASTERNODE_STATUS])
    expect(isActiveMasternode({ status: DISSOLVING_MASTERNODE_STATUS })).toBe(false)
    expect(isBannedMasternode({ status: DISSOLVING_MASTERNODE_STATUS })).toBe(false)

    expect(masternodeStatus(DISSOLVED_MASTERNODE_STATUS).label).toBe('Dissolved')
    expect(masternodeStatusPillClass(DISSOLVED_MASTERNODE_STATUS)).toBe(MASTERNODE_STATUS_PILL_CLASSES[DISSOLVED_MASTERNODE_STATUS])
    expect(isActiveMasternode({ status: DISSOLVED_MASTERNODE_STATUS })).toBe(false)
    expect(isBannedMasternode({ status: DISSOLVED_MASTERNODE_STATUS })).toBe(false)

    const dissolvedNode = makeSharedNode({ status: DISSOLVED_MASTERNODE_STATUS })
    expect(canDissolveSharedNode(dissolvedNode)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(dissolvedNode)).toBe(NODE_DETAIL_COPY.dissolvedDisabledReason)
    expect(canUpdateNodeRegistrar(dissolvedNode)).toBe(false)
    expect(updateRegistrarDisabledReason(dissolvedNode)).toBe(NODE_DETAIL_COPY.dissolvedDisabledReason)
    expect(canUpdateNodeService(dissolvedNode)).toBe(false)
    expect(updateServiceDisabledReason(dissolvedNode)).toBe(NODE_DETAIL_COPY.dissolvedDisabledReason)
    const dissolvedSolo = makeSharedNode({ isShared: false, shares: null, status: DISSOLVED_MASTERNODE_STATUS })
    expect(canRevokeNode(dissolvedSolo)).toBe(false)
    expect(revokeNodeDisabledReason(dissolvedSolo)).toBe(NODE_DETAIL_COPY.dissolvedDisabledReason)
  })

  it('detects confirmed dissolution from PROVIDER_DISSOLVE history or spent collateral inputs', () => {
    expect(isHistoryDissolved(null)).toBe(false)
    expect(isHistoryDissolved(undefined)).toBe(false)
    const activeHistory: MasternodeHistoryDto = {
      proTxHash: PRO_TX_HASH,
      payouts: [],
      providerTransactions: [{ txid: 'reg1', type: 'PROVIDER_REGISTRATION', blockHeight: 900, time: 1_700_000_000 }],
    }
    expect(isHistoryDissolved(activeHistory)).toBe(false)

    const dissolvedHistory: MasternodeHistoryDto = {
      proTxHash: PRO_TX_HASH,
      payouts: [],
      providerTransactions: [
        { txid: 'reg1', type: 'PROVIDER_REGISTRATION', blockHeight: 900, time: 1_700_000_000 },
        { txid: 'dis1', type: ' provider_dissolve ', blockHeight: 950, time: 1_700_001_000 },
      ],
    }
    expect(isHistoryDissolved(dissolvedHistory)).toBe(true)

    const node = makeSharedNode({ collateralTxid: 'AA'.repeat(32), collateralVout: 2 })
    const unrelatedTxs: Array<Pick<Transaction, 'vin' | 'type'>> = [
      {
        type: 'standard',
        vin: [{ value: '10', n: 0, addr: 'yA', prevTxId: 'aa'.repeat(32), prevVout: 0, sequence: 0xffffffff }],
      },
    ]
    expect(isCollateralSpentInTransactions(node, unrelatedTxs)).toBe(false)

    const spendTxs: Array<Pick<Transaction, 'vin' | 'type'>> = [
      {
        type: 'provider_dissolve',
        vin: [{ value: '1000', n: 0, addr: 'yCol', prevTxId: 'aa'.repeat(32), prevVout: 2, sequence: 0xffffffff }],
      },
    ]
    expect(isCollateralSpentInTransactions(node, spendTxs)).toBe(true)
    expect(isCollateralSpentInTransactions({ collateralTxid: null, collateralVout: 0 }, spendTxs)).toBe(false)
    expect(isCollateralSpentInTransactions({ collateralTxid: 'aa'.repeat(32), collateralVout: null }, spendTxs)).toBe(false)
  })
})
