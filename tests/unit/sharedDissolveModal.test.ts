import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MasternodeDto } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVING_MASTERNODE_STATUS,
  MASTERNODE_STATUS_PILL_CLASSES,
  PENDING_DISSOLVE_TTL_MS,
  REGISTERING_MASTERNODE_STATUS,
} from '@renderer/constants/masternodes'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import {
  canUpdateNodeService,
  isActiveMasternode,
  isBannedMasternode,
  masternodeStatus,
  masternodeStatusPillClass,
  updateServiceDisabledReason,
} from '@renderer/utils/masternodeNodes'
import {
  applyPendingDissolves,
  canDissolveSharedNode,
  dissolveSharedNodeDisabledReason,
  findPendingDissolve,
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

  it('classifies Dissolving status pill without treating it as Active or Banned', () => {
    expect(masternodeStatus(DISSOLVING_MASTERNODE_STATUS).label).toBe('Dissolving')
    expect(masternodeStatusPillClass(DISSOLVING_MASTERNODE_STATUS)).toBe(MASTERNODE_STATUS_PILL_CLASSES[DISSOLVING_MASTERNODE_STATUS])
    expect(isActiveMasternode({ status: DISSOLVING_MASTERNODE_STATUS })).toBe(false)
    expect(isBannedMasternode({ status: DISSOLVING_MASTERNODE_STATUS })).toBe(false)
  })
})
