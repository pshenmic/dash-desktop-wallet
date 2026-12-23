import { describe, expect, it } from 'vitest'
import type { MasternodeDto } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTERING_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import {
  canDissolveSharedNode,
  dissolveSharedNodeDisabledReason,
  resolveActingShare,
  signableShareActors,
} from '@renderer/utils/sharedDissolve'

const PRO_TX_HASH = '58842219'.repeat(8)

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

describe('shared masternode dissolve helpers', () => {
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

    const watchOnly = makeSharedNode({
      shares: [
        { ownerAddress: 'yWatchOnly', amountDuffs: 1000_00000000n, keyIndex: null, imported: true, canSign: false },
      ],
    })
    expect(canDissolveSharedNode(watchOnly)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(watchOnly)).toBe(DISSOLVE_SHARED_COPY.shareOwnerKeyRequired)
  })
})
