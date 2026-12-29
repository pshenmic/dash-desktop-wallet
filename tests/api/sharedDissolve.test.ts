import {beforeEach, describe, expect, it, vi} from 'vitest'
import {
  CollateralShare,
  ExtNetInfo,
  Input,
  OutPoint,
  Output,
  PrivateKey,
  recoverHashSigner,
  Script,
  Transaction,
  TransactionType,
  utils as sdkUtils,
} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {ProDisTx} from 'dash-core-sdk/src/types/ExtraPayload/ProDisTx.js'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {EMPTY_COMPACT_SIGNATURE_HEX, SEQUENCE_FINAL} from '../../src/main/src/constants/chain'
import {MasternodeDAO} from '../../src/main/src/database/MasternodeDAO'
import {MasternodeIdentityDAO} from '../../src/main/src/database/MasternodeIdentityDAO'
import {Preferences} from '../../src/main/src/preferences'
import {WalletProviderFactory} from '../../src/main/src/providers/WalletProviderFactory'
import {MasternodeService} from '../../src/main/src/services/core/MasternodeService'
import {MasternodeDiscoveryProcess} from '../../src/main/src/processes/MasternodeDiscoveryProcess'
import {DissolveSharedMasternodeHandler} from '../../src/main/src/api/masternodes/dissolveSharedMasternode'
import {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import {MasternodeKeyFilter, MasternodeKeys, NetworkMasternode} from '../../src/main/src/types/Masternode'
import {masternodeKeyDeriver} from '../../src/main/src/utils/masternodeKeys'
import {nodeKeyValues} from '../../src/main/src/utils/masternodes'
import {harness, Harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

const {getTransaction, getBestBlockHeight} = vi.hoisted(() => ({
  getTransaction: vi.fn(),
  getBestBlockHeight: vi.fn(),
}))
vi.mock('../../src/main/src/utils/coreSDK', () => ({
  coreSDK: () => ({getTransaction, getBestBlockHeight}),
}))

const DASH = 100_000_000n
const SHARE_0 = 600n * DASH
const SHARE_1 = 400n * DASH
const EARLY_BLOCKS = 17_280
const EARLY_PENALTY = 5n * DASH
const REGISTERED_HEIGHT = 100
const REGISTRATION_FUNDING = 'aa'.repeat(32)

const otherOwner = PrivateKey.fromBytes(new Uint8Array(32).fill(22), 'testnet', true)
const refundOne = PrivateKey.fromBytes(new Uint8Array(32).fill(31), 'testnet', true).getAddress()
const refundTwo = PrivateKey.fromBytes(new Uint8Array(32).fill(32), 'testnet', true).getAddress()
const voting = PrivateKey.fromBytes(new Uint8Array(32).fill(33), 'testnet', true).getAddress()

function registrationTx(ownerAddress: string): Transaction {
  const shares = [
    new CollateralShare(
      SHARE_0,
      Output.createP2PKH(0n, refundOne).script,
      new Script(),
      bytesToHex(sdkUtils.addressToPublicKeyHash(ownerAddress)),
    ),
    new CollateralShare(
      SHARE_1,
      Output.createP2PKH(0n, refundTwo).script,
      new Script(),
      otherOwner.getPublicKey().getPublicKeyHash(),
    ),
  ]
  const payload = new ProRegTX(
    3, 0, 0, new OutPoint('00'.repeat(32), 0), undefined, undefined,
    '00'.repeat(20), 'ab'.repeat(48), bytesToHex(sdkUtils.addressToPublicKeyHash(voting)),
    500, new Script(), '00'.repeat(32), undefined, undefined, undefined, '',
    {
      netInfo: new ExtNetInfo(),
      payouts: [],
      shares,
      joinSigs: shares.map(() => EMPTY_COMPACT_SIGNATURE_HEX),
      earlyPeriodBlocks: EARLY_BLOCKS,
      earlyPenalty: EARLY_PENALTY,
    },
  )
  return new Transaction(
    [new Input(REGISTRATION_FUNDING, 0, new Script(), SEQUENCE_FINAL)],
    [new Output(1_000n * DASH, Script.sharedCollateral())],
    0, 3, TransactionType.TRANSACTION_PROVIDER_REGISTER, payload,
  )
}

function sharedNode(proTxHash: string, ownerAddress: string): NetworkMasternode {
  return {
    proTxHash, type: 'Regular', status: 'ENABLED', posePenaltyScore: 0,
    collateralTxid: proTxHash, collateralVout: 0, collateralAddress: null,
    serviceAddress: '198.51.100.10:19999', countryCode: null, payeeAddress: null, ownerAddress: null, votingAddress: voting,
    operatorPublicKey: 'ab'.repeat(48), platformNodeId: null, platformP2PPort: null, platformHttpPort: null,
    lastPaidBlock: 1000, lastPaidTime: 1700000000, registeredHeight: REGISTERED_HEIGHT, isShared: true,
    shares: [
      {ownerAddress, amountDuffs: SHARE_0},
      {ownerAddress: otherOwner.getAddress(), amountDuffs: SHARE_1},
    ],
  }
}

describe('MasternodeService shared dissolution', () => {
  let wired: Harness
  let walletId: string
  let keys: MasternodeKeys
  let ownerAddress: string
  let registration: Transaction
  let proTxHash: string
  let list: NetworkMasternode[]
  let listed: Set<string>
  let broadcast: string[]
  let refreshListed: ReturnType<typeof vi.fn>
  let masternodes: MasternodeService
  let dissolveHandler: DissolveSharedMasternodeHandler

  async function setUpRegistration(owner: string): Promise<void> {
    keys = (await wired.walletDAO.getMasternodeKeys(walletId))!
    ownerAddress = owner
    registration = registrationTx(owner)
    proTxHash = registration.hash()
    list = [sharedNode(proTxHash, owner)]
    listed = new Set([proTxHash])
    getTransaction.mockResolvedValue({transaction: registration.bytes(), height: REGISTERED_HEIGHT})
    getBestBlockHeight.mockResolvedValue({height: 150})
  }

  beforeEach(async () => {
    getTransaction.mockReset()
    getBestBlockHeight.mockReset()
    wired = await harness()
    walletId = await wired.createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
    keys = (await wired.walletDAO.getMasternodeKeys(walletId))!
    ownerAddress = masternodeKeyDeriver(keys, 'testnet', 'owner').derive(0).address
    broadcast = []
    refreshListed = vi.fn()
    await setUpRegistration(ownerAddress)

    const provider = {
      ensureReady: async () => undefined,
      getWalletUtxos: async () => [],
      getMasternodes: async (filter: MasternodeKeyFilter, values: string[]) =>
        list.filter(entry => nodeKeyValues(filter, entry).some(key => values.includes(key))),
      getRegisteredPlatformNodeIds: async () => new Set<string>(),
      watchMasternodes: async () => [],
    }
    const walletSync = {
      getListedMasternodes: () => ({proTxHashes: new Set(listed), askedAt: 0, v24Active: true}),
      refreshListedMasternodes: refreshListed,
      broadcastTransaction: async (hex: string) => {
        broadcast.push(hex)
        return {txid: Transaction.fromHex(hex).hash(), peersDelivered: ['peer']}
      },
    } as unknown as WalletSyncService
    masternodes = new MasternodeService(
      wired.walletDAO, wired.masternodeKeyDAO, new MasternodeDAO(wired.knex), new MasternodeIdentityDAO(wired.knex),
      wired.transactionDAO,
      {forWallet: () => provider} as unknown as WalletProviderFactory,
      wired.addressDAO, Preferences.default(),
    )
    const discovery = new MasternodeDiscoveryProcess(masternodes, walletSync)
    dissolveHandler = new DissolveSharedMasternodeHandler(masternodes, wired.walletService, walletSync, discovery)
  })

  it('builds, signs and broadcasts a unilateral dissolution', async () => {
    const result = await dissolveHandler.handle(null as never, walletId, proTxHash, PASSWORD)

    expect(broadcast).toHaveLength(1)
    const tx = Transaction.fromHex(broadcast[0])
    expect(result.txid).toBe(tx.hash())
    expect(result.peersAcked).toBe(1)
    expect(tx.type).toBe(TransactionType.TRANSACTION_PROVIDER_DISSOLVE)
    expect(tx.inputs).toHaveLength(1)
    expect(tx.inputs[0]).toMatchObject({txId: proTxHash, vOut: 0})
    expect(tx.inputs[0].scriptSig.hex()).toBe('')
    expect(tx.outputs.map(output => [output.script.hex(), output.satoshis])).toEqual([
      [Output.createP2PKH(0n, refundTwo).script.hex(), SHARE_1 + EARLY_PENALTY],
      [Output.createP2PKH(0n, refundOne).script.hex(), SHARE_0 - EARLY_PENALTY - result.fee],
    ])
    const payload = tx.extraPayload as ProDisTx
    expect(payload.proTxHash).toBe(proTxHash)
    expect(payload.actorIndex).toBe(0)
    expect(payload.sigs).toHaveLength(1)
    expect(payload.sigs[0]).not.toBe(EMPTY_COMPACT_SIGNATURE_HEX)
    const recovered = recoverHashSigner(
      hexToBytes(tx.dissolveSignHash()).toReversed(),
      hexToBytes(payload.sigs[0]),
    ).getAddress(sdkUtils.networkValueToEnumValue('testnet'))
    expect(recovered).toBe(ownerAddress)
  })

  it('drops the penalty after the early period', async () => {
    getBestBlockHeight.mockResolvedValue({height: REGISTERED_HEIGHT + EARLY_BLOCKS + 5})
    const result = await dissolveHandler.handle(null as never, walletId, proTxHash, PASSWORD)
    const tx = Transaction.fromHex(broadcast[0])
    expect(tx.outputs.map(output => output.satoshis)).toEqual([SHARE_1, SHARE_0 - result.fee])
  })

  it('refuses a wrong password and an unlisted node', async () => {
    await expect(dissolveHandler.handle(null as never, walletId, proTxHash, 'wrong-password'))
      .rejects.toThrow('Invalid wallet password')
    expect(broadcast).toEqual([])

    listed.clear()
    await expect(dissolveHandler.handle(null as never, walletId, proTxHash, PASSWORD))
      .rejects.toThrow("network's masternode list does not carry")
    expect(refreshListed).toHaveBeenCalled()
    expect(broadcast).toEqual([])
  })

  it('signs with a share owner key held on an ordinary wallet address', async () => {
    const {address} = (await wired.addressDAO.getAddressesByWalletId(walletId)).receiving[0]
    await setUpRegistration(address)

    await expect(dissolveHandler.handle(null as never, walletId, proTxHash, PASSWORD)).resolves.toMatchObject({peersAcked: 1})
    const tx = Transaction.fromHex(broadcast.at(-1)!)
    const payload = tx.extraPayload as ProDisTx
    const recovered = recoverHashSigner(
      hexToBytes(tx.dissolveSignHash()).toReversed(),
      hexToBytes(payload.sigs[0]),
    ).getAddress(sdkUtils.networkValueToEnumValue('testnet'))
    expect(recovered).toBe(address)
  })
})
