import {describe, expect, it} from 'vitest'
import {OutPoint, Script, Transaction as SDKTransaction, TransactionType} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {ProUpServTx} from 'dash-core-sdk/src/types/ExtraPayload/ProUpServTx.js'
import {P2PWalletProvider} from '../../src/main/src/providers/P2PWalletProvider'
import type {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import type {AddressDAO} from '../../src/main/src/database/AddressDAO'
import type {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import type {CorePrevOutService} from '../../src/main/src/services/core/CorePrevOutService'
import type {GeoIPLookup} from '../../src/main/src/types/GeoIP'
import type {NetworkMasternode} from '../../src/main/src/types/Masternode'
import type {Transaction, TransactionOutput} from '../../src/main/src/types/Transaction'

function node(proTxHash: string, fields: Partial<NetworkMasternode> = {}): NetworkMasternode {
  return {
    proTxHash, type: 'Regular', status: 'ENABLED', posePenaltyScore: null,
    collateralTxid: 'c'.repeat(64), collateralVout: 0, collateralAddress: null,
    serviceAddress: '1.2.3.4:19999', countryCode: null, payeeAddress: null, ownerAddress: 'yowner', votingAddress: 'yvoting',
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

const rawServiceUpdate = (proTxHash: string): Uint8Array => {
  const payload = new ProUpServTx(2, 0, proTxHash, '1.2.3.4', 19999, new Script(), '00'.repeat(32),
    undefined, undefined, undefined, '')
  return new SDKTransaction(undefined, undefined, undefined, 3, TransactionType.TRANSACTION_PROVIDER_UPDATE_SERVICE, payload).bytes()
}

const blockTime = (blockHeight: number): number => 1_700_000_000 + blockHeight * 150

const output = (n: number, address: string, value: string): TransactionOutput =>
  ({n, address, value, spentTxId: '', spentIndex: 0, spentHeight: 0})

const walletTx = (
  txid: string,
  blockHeight: number,
  vout: TransactionOutput[],
  fields: Partial<Transaction> = {},
): Transaction => ({
  address: '', type: 'COINBASE', direction: 1, inAmount: 0n, outAmount: 0n, transferAmount: 0n,
  usdAmount: '0.0', date: new Date(blockTime(blockHeight) * 1000), size: 200, blockHeight,
  status: 'Pending', walletId: 'w1', confirmations: 0, txid, vin: [], vout,
  instantLocked: false, chainlocked: false, isLocal: false, ...fields,
})

const provider = (
  list: NetworkMasternode[] | null,
  rawSpecial: Uint8Array[] = [],
  phase: 'synced' | 'syncing' = 'synced',
  walletTransactions: Transaction[] = [],
  geoIP: GeoIPLookup = {countryCode: () => null},
): P2PWalletProvider => {
  const walletSyncService = {
    getMasternodeList: () => list,
    waitForMasternodeList: async () => list,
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
    getTransactionsByWallet: async () => walletTransactions,
  } as unknown as TransactionDAO
  return new P2PWalletProvider(transactionDAO, 'w1', walletSyncService, addressDAO, {} as CorePrevOutService, 'testnet', geoIP)
}

describe('masternodes from the p2p list', () => {
  it('has no answer before the first proven list arrives', async () => {
    expect(await provider(null).getMasternodes('voting', ['yvoting'])).toBeNull()
    expect(await provider(null).getMasternodeSnapshot()).toBeNull()
    expect(await provider(null).getMasternodeHistory('a'.repeat(64))).toEqual({
      proTxHash: 'a'.repeat(64), payouts: [], providerTransactions: [],
    })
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

  it('reads each node country from its service address', async () => {
    const found = await provider(
      [node('a'), node('b', {serviceAddress: '5.6.7.8:19999'})],
      [], 'synced', [],
      {countryCode: address => address?.startsWith('1.2.3.4') ? 'US' : null},
    ).getMasternodes('owner', ['yowner'])
    expect(found!.map(({proTxHash, countryCode}) => [proTxHash, countryCode])).toEqual([['a', 'US'], ['b', null]])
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

  it('fills the last payout and an enabled regular penalty score from coinbases', async () => {
    const a = 'a'.repeat(64)
    const b = 'b'.repeat(64)
    const c = 'c'.repeat(64)
    const list = [
      node(a, {payeeAddress: 'ypayee', ownerAddress: 'yowner'}),
      node(b, {status: 'POSE_BANNED', payeeAddress: 'ynone', ownerAddress: 'yowner'}),
      node(c, {type: 'Evo', payeeAddress: 'ynone', ownerAddress: 'yowner'}),
    ]
    const transactions = [
      walletTx('p1', 20, [output(0, 'yminer', '1.00000000'), output(1, 'ypayee', '2.50000000')]),
      walletTx('p2', 30, [output(0, 'yminer', '1.00000000'), output(1, 'ypayee', '2.50000000')]),
      // Owner and voting keys may not receive a node's payout.
      walletTx('p3', 40, [output(0, 'yminer', '1.00000000'), output(1, 'yowner', '2.50000000')]),
    ]

    const found = await provider(list, [], 'synced', transactions).getMasternodes('owner', ['yowner'])

    expect(found!.map(({proTxHash, posePenaltyScore, lastPaidBlock, lastPaidTime}) =>
      [proTxHash, posePenaltyScore, lastPaidBlock, lastPaidTime])).toEqual([
      [a, 0, 30, blockTime(30)],
      [b, null, null, null],
      [c, null, null, null],
    ])
  })

  it('matches shared payouts by the payout address list, not its owner keys', async () => {
    const hash = 'e'.repeat(64)
    const list = [node(hash, {
      ownerAddress: null, isShared: true, payeeAddress: 'yreward1, yreward2',
      shares: [
        {ownerAddress: 'yowner1', amountDuffs: 50000000000n},
        {ownerAddress: 'yowner2', amountDuffs: 30000000000n},
        {ownerAddress: 'yowner3', amountDuffs: 20000000000n},
      ],
    })]
    const transactions = [
      walletTx('p1', 50, [
        output(0, 'yminer', '1.00000000'),
        output(1, 'yreward1', '1.00000000'),
        output(2, 'yreward2', '0.60000000'),
      ]),
      walletTx('p2', 40, [output(0, 'yminer', '1.00000000'), output(1, 'yowner1', '1.00000000')]),
    ]

    expect((await provider(list, [], 'synced', transactions).getMasternodeHistory(hash)).payouts).toEqual([
      {txid: 'p1', blockHeight: 50, time: blockTime(50), amountDuffs: 160_000_000n},
    ])
    const [found] = (await provider(list, [], 'synced', transactions).getMasternodes('owner', ['yowner1']))!
    expect([found.lastPaidBlock, found.lastPaidTime]).toEqual([50, blockTime(50)])
  })

  it('answers coinbase payouts and matching local provider transactions newest first', async () => {
    const registration = rawProRegTx('302f2615e6955cce8ed3cff81e8011bfd3a2991f')
    const hash = SDKTransaction.fromBytes(registration).hash()
    const update = rawServiceUpdate(hash)
    const otherUpdate = rawServiceUpdate('cd'.repeat(32))
    const updateTxid = SDKTransaction.fromBytes(update).hash()
    const otherTxid = SDKTransaction.fromBytes(otherUpdate).hash()
    const transactions = [
      walletTx('p1', 10, [output(0, 'yminer', '1.00000000'), output(1, 'ypayee', '1.00000000')]),
      walletTx('p2', 20, [
        output(0, '', '0.00000000'),
        output(1, 'ypayee', '2.50000000'),
        output(2, 'yshare', '0.25000000'),
        output(3, 'yminer', '1.00000000'),
      ]),
      walletTx('p3', 25, [output(0, 'yminer', '1.00000000'), output(1, 'yother', '1.00000000')]),
      walletTx('p4', 0, [output(0, 'yminer', '1.00000000'), output(1, 'ypayee', '1.00000000')]),
      walletTx(hash, 12, [], {type: 'PROVIDER_REGISTRATION'}),
      walletTx(updateTxid, 15, [], {type: 'PROVIDER_UPDATE_SERVICE'}),
      walletTx(otherTxid, 16, [], {type: 'PROVIDER_UPDATE_SERVICE'}),
    ]

    const history = await provider(
      [node(hash, {payeeAddress: 'ypayee', shares: [{ownerAddress: 'yshare', amountDuffs: 20000000000n}]})],
      [registration, update, otherUpdate],
      'synced',
      transactions,
    ).getMasternodeHistory(hash.toUpperCase())

    expect(history).toEqual({
      proTxHash: hash,
      payouts: [
        {txid: 'p2', blockHeight: 20, time: blockTime(20), amountDuffs: 250_000_000n},
        {txid: 'p1', blockHeight: 10, time: blockTime(10), amountDuffs: 100_000_000n},
      ],
      providerTransactions: [
        {txid: updateTxid, type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 15, time: blockTime(15)},
        {txid: hash, type: 'PROVIDER_REGISTRATION', blockHeight: 12, time: blockTime(12)},
      ],
    })
  })
})
