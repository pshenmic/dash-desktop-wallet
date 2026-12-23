import {describe, expect, it} from 'vitest'
import {OutPoint, Script, Transaction as SDKTransaction, TransactionType} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {P2PWalletProvider} from '../../src/main/src/providers/P2PWalletProvider'
import type {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import type {AddressDAO} from '../../src/main/src/database/AddressDAO'
import type {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import type {CorePrevOutService} from '../../src/main/src/services/core/CorePrevOutService'
import type {NetworkMasternode} from '../../src/main/src/types/Masternode'

function node(proTxHash: string, fields: Partial<NetworkMasternode> = {}): NetworkMasternode {
  return {
    proTxHash, type: 'Regular', status: 'ENABLED', posePenaltyScore: null,
    collateralTxid: 'c'.repeat(64), collateralVout: 0, collateralAddress: null,
    serviceAddress: '1.2.3.4:19999', payeeAddress: null, ownerAddress: 'yowner', votingAddress: 'yvoting',
    operatorPublicKey: 'ff'.repeat(48), platformNodeId: null, platformP2PPort: null, platformHttpPort: null,
    lastPaidBlock: null, lastPaidTime: null, registeredHeight: 10, isShared: false, shares: [], ...fields,
  }
}

const OURS = 'yeRZBWYfeNE4yVUHV4ZLs83Ppn9aMRH57A'

const rawProRegTx = (platformNodeId: string): Uint8Array => {
  const payload = new ProRegTX(2, 1, 0, new OutPoint('ab'.repeat(32), 0), '1.2.3.4', 19999,
    '00'.repeat(20), 'ff'.repeat(48), '00'.repeat(20), 0, new Script(), '00'.repeat(32),
    platformNodeId, 36656, 1443, '')
  return new SDKTransaction(undefined, undefined, undefined, 3, TransactionType.TRANSACTION_PROVIDER_REGISTER, payload).bytes()
}

const provider = (
  list: NetworkMasternode[] | null,
  rawSpecial: Uint8Array[] = [],
  phase: 'synced' | 'syncing' = 'synced',
): P2PWalletProvider => {
  const walletSyncService = {
    getMasternodeList: () => list,
    getStatus: () => ({tipHeight: 100, phase, walletId: 'w1'}),
    getChainStats: async () => ({
      blockTimeMs: 150_000,
      masternodeRewardDuffs: 1_232_835_306n,
      platformRewardDuffs: 462_313_239n,
    }),
  } as unknown as WalletSyncService
  const addressDAO = {
    getAddressesByWalletId: async () => ({receiving: [{address: OURS}], change: []}),
  } as unknown as AddressDAO
  const transactionDAO = {
    getUtxosByAddresses: async () => [{txid: 'c'.repeat(64), vout: 0, satoshis: '100000000000', address: OURS, height: 5, blockTime: 0}],
    getLockedOutpoints: async () => [],
    getRawSpecialTransactions: async () => rawSpecial,
  } as unknown as TransactionDAO
  return new P2PWalletProvider(transactionDAO, 'w1', walletSyncService, addressDAO, {} as CorePrevOutService, 'testnet')
}

describe('masternodes from the p2p list', () => {
  it('has no answer before the first proven list arrives', async () => {
    expect(await provider(null).getMasternodes('voting', ['yvoting'])).toBeNull()
    expect(await provider(null).getMasternodeSnapshot()).toBeNull()
  })

  it('summarizes network node types and statuses from the list', async () => {
    expect(await provider([
      node('a'),
      node('b', {status: 'POSE_BANNED'}),
      node('c', {type: 'Evo'}),
    ]).getMasternodeSnapshot()).toEqual({
      total: 3, regular: 2, evo: 1, regularEnabled: 1, evoEnabled: 1,
      blockTimeMs: 150_000,
      masternodeRewardDuffs: 1_232_835_306n,
      platformRewardDuffs: 462_313_239n,
    })
  })

  it('answers the same OR-of-values search the Dashscan filters run', async () => {
    const list = [node('a'), node('b', {ownerAddress: 'yother', votingAddress: 'ynone'})]
    expect((await provider(list).getMasternodes('owner', ['yowner', 'yother']))!.map(({proTxHash}) => proTxHash)).toEqual(['a', 'b'])
    expect((await provider(list).getMasternodes('voting', ['yvoting']))!.map(({proTxHash}) => proTxHash)).toEqual(['a'])
  })

  // A collateral made outside the ProRegTx has no address in the index.
  it('finds our collateral by the coin it spends from', async () => {
    const found = await provider([node('a'), node('b', {collateralTxid: 'd'.repeat(64)})]).getMasternodes('collateral', [OURS])
    expect(found!.map(({proTxHash, collateralAddress}) => [proTxHash, collateralAddress])).toEqual([['a', OURS]])
  })

  it('finds a shared node by a share owner address', async () => {
    const shared = node('s', {ownerAddress: null, isShared: true, shares: [{ownerAddress: 'yshare', amountDuffs: 20000000000n}]})
    expect((await provider([shared, node('a')]).getMasternodes('owner', ['yshare']))!.map(({proTxHash}) => proTxHash)).toEqual(['s'])
  })

  it('answers platform ids the current list carries and the wallet history remembers', async () => {
    const found = await provider(
      [node('a'), node('b', {type: 'Evo', platformNodeId: 'current'})],
      [rawProRegTx('302f2615e6955cce8ed3cff81e8011bfd3a2991f')],
    ).getRegisteredPlatformNodeIds()

    expect([...found!].sort()).toEqual(['302f2615e6955cce8ed3cff81e8011bfd3a2991f', 'current'])
  })

  it('has no platform answer before the list or a full scan', async () => {
    expect(await provider(null).getRegisteredPlatformNodeIds()).toBeNull()
    expect(await provider([node('a')], [], 'syncing').getRegisteredPlatformNodeIds()).toBeNull()
  })
})
