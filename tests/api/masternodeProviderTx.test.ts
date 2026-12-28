import {beforeEach, describe, expect, it} from 'vitest'
import {hexToBytes} from '@noble/hashes/utils.js'
import {bls, Input, Output, recoverHashSigner, recoverMessageSigner, Script, Transaction, TransactionType, utils as sdkUtils} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {ProUpRegTx} from 'dash-core-sdk/src/types/ExtraPayload/ProUpRegTx.js'
import {ProUpRevTx} from 'dash-core-sdk/src/types/ExtraPayload/ProUpRevTx.js'
import {ProUpServTx} from 'dash-core-sdk/src/types/ExtraPayload/ProUpServTx.js'
import {bls12_381} from '@noble/curves/bls12-381.js'
import {bytesToHex} from '@noble/hashes/utils.js'
import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {ADDRESS_PREFIX} from '../../src/main/src/constants/addresses'
import {MasternodeDAO} from '../../src/main/src/database/MasternodeDAO'
import {MasternodeIdentityDAO} from '../../src/main/src/database/MasternodeIdentityDAO'
import {Preferences} from '../../src/main/src/preferences'
import {SEQUENCE_FINAL} from '../../src/main/src/constants/chain'
import {MIN_RELAY_FEE_DUFFS} from '../../src/main/src/constants/fee/core'
import {coreFeeDuffsFor} from '../../src/main/src/utils/coreFeeRate'
import {WalletProviderFactory} from '../../src/main/src/providers/WalletProviderFactory'
import {MasternodeService} from '../../src/main/src/services/core/MasternodeService'
import {MasternodeDiscoveryProcess} from '../../src/main/src/processes/MasternodeDiscoveryProcess'
import {PreviewMasternodeRegistrationHandler} from '../../src/main/src/api/masternodes/previewMasternodeRegistration'
import {RevokeMasternodeHandler} from '../../src/main/src/api/masternodes/revokeMasternode'
import {SignAndBroadcastMasternodeRegistrationHandler} from '../../src/main/src/api/masternodes/signAndBroadcastMasternodeRegistration'
import {UpdateMasternodeRegistrarHandler} from '../../src/main/src/api/masternodes/updateMasternodeRegistrar'
import {UpdateMasternodeServiceHandler} from '../../src/main/src/api/masternodes/updateMasternodeService'
import {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import {
  MasternodeKeyChain,
  MasternodeKeyFilter,
  MasternodeKeys,
  MasternodeRegistrarUpdate,
  MasternodeRegistration,
  MasternodeRegistrationPreview,
  MasternodeServiceUpdate,
  NetworkMasternode,
} from '../../src/main/src/types/Masternode'
import {UTXO} from '../../src/main/src/types/UTXO'
import {masternodeKeyDeriver} from '../../src/main/src/utils/masternodeKeys'
import {platformNodeId} from '../../src/main/src/utils/platformNodeKeys'
import {encryptImportedKey} from '../../src/main/src/utils/importedKeyEncryption'
import {withUnlockedWallet} from '../../src/main/src/utils/walletSeed'
import {masternodeIdentityIds} from '../../src/main/src/utils/masternodeIdentities'
import {nodeKeyValues} from '../../src/main/src/utils/masternodes'
import {harness, Harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

const DASH = 100_000_000n

const p2pkhScript = (address: string): Script => {
  const script = new Script()
  script.pushOpCode('OP_DUP')
  script.pushOpCode('OP_HASH160')
  script.pushOpCode('OP_PUSHBYTES_20', sdkUtils.addressToPublicKeyHash(address))
  script.pushOpCode('OP_EQUALVERIFY')
  script.pushOpCode('OP_CHECKSIG')
  return script
}

const utxo = (address: string, satoshis: bigint, txId: string): UTXO =>
  ({address, satoshis, txId, vOut: 0, script: p2pkhScript(address), height: 1_000_000, timestamp: null, confirmations: 20, isLocked: false})

function node(proTxHash: string, fields: Partial<NetworkMasternode>): NetworkMasternode {
  return {
    proTxHash, type: 'Regular', status: 'ENABLED', posePenaltyScore: 0,
    collateralTxid: 'ee'.repeat(32), collateralVout: 0, collateralAddress: 'ynobody',
    serviceAddress: '1.2.3.4:19999', countryCode: null, payeeAddress: 'ypayee', ownerAddress: 'ynobody', votingAddress: 'ynobody',
    operatorPublicKey: 'ff'.repeat(48), platformNodeId: null, platformP2PPort: null, platformHttpPort: null,
    lastPaidBlock: 0, lastPaidTime: 0, registeredHeight: null, isShared: false, shares: [], ...fields,
  }
}

const NODE_ID = '5b6ddd9532c5863b8bb113ef92d77f77b66f859b'
const EVO_FIELDS: Partial<MasternodeRegistration> =
  {type: 'Evo', platformP2PPort: 36656, platformHttpPort: 1443}

function payloadSigner(payload: ProRegTX | ProUpRegTx): string {
  const signature = hexToBytes(payload.payloadSig)
  const signer = payload instanceof ProRegTX
    ? recoverMessageSigner(payload.signString('testnet'), signature)
    : recoverHashSigner(payload.payloadHash(), signature)
  return signer.getAddress(sdkUtils.networkValueToEnumValue('testnet'))
}

const keyIdOf = (address: string): string => bytesToHex(sdkUtils.addressToPublicKeyHash(address))

describe('MasternodeService provider transactions', () => {
  let wired: Harness
  let walletId: string
  let keys: MasternodeKeys
  let owned: string[]
  let utxos: UTXO[]
  let list: NetworkMasternode[] | null
  let history: Set<string>
  let broadcast: string[]
  // Nodes the source still returns but the network's list no longer carries.
  let gone: Set<string>
  let v24Active: boolean
  let masternodes: MasternodeService
  let discovery: MasternodeDiscoveryProcess
  let previewHandler: PreviewMasternodeRegistrationHandler
  let registerHandler: SignAndBroadcastMasternodeRegistrationHandler
  let updateRegistrarHandler: UpdateMasternodeRegistrarHandler
  let updateServiceHandler: UpdateMasternodeServiceHandler
  let revokeHandler: RevokeMasternodeHandler
  let masternodeIdentities: MasternodeIdentityDAO

  const key = (chain: MasternodeKeyChain, index: number): string =>
    masternodeKeyDeriver(keys, 'testnet', chain).derive(index).address

  const registration = (fields: Partial<MasternodeRegistration> = {}): MasternodeRegistration => ({
    type: 'Regular',
    collateral: {txid: 'cc'.repeat(32), vout: 0},
    serviceAddress: '45.33.12.7:19999',
    payoutAddress: owned[2],
    operatorReward: 0,
    ownerAddress: null,
    votingAddress: null,
    operatorPublicKey: null,
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    ...fields,
  })

  async function register(fields: Partial<MasternodeRegistration> = {}): Promise<{tx: Transaction; payload: ProRegTX; fee: bigint}> {
    const preview = await previewRegistration(registration(fields))
    const result = await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
    const tx = Transaction.fromHex(broadcast.at(-1)!)
    expect(result.proTxHash).toBe(tx.hash())
    return {tx, payload: tx.extraPayload as ProRegTX, fee: result.fee}
  }

  async function recordPending(unsignedHex: string, isLocal = true): Promise<string> {
    const tx = Transaction.fromHex(unsignedHex)
    await wired.transactionDAO.recordPendingTx(walletId, {
      txid: tx.hash(),
      raw: tx.bytes(),
      inputs: [],
      outputs: [],
    }, isLocal)
    return tx.hash()
  }

  beforeEach(async () => {
    wired = await harness()
    walletId = await wired.createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
    keys = (await wired.walletDAO.getMasternodeKeys(walletId))!
    owned = (await wired.walletService.getAddressesByWalletId(walletId)).receiving.slice(0, 3).map(a => a.address)
    utxos = [utxo(owned[0], 1_000n * DASH, 'cc'.repeat(32)), utxo(owned[1], DASH, 'aa'.repeat(32))]
    list = []
    history = new Set()
    broadcast = []
    gone = new Set()
    v24Active = true

    const provider = {
      ensureReady: async () => undefined,
      getWalletUtxos: async () => utxos,
      getMasternodes: async (filter: MasternodeKeyFilter, values: string[]) =>
        list?.filter(entry => nodeKeyValues(filter, entry).some(key => values.includes(key))) ?? null,
      getRegisteredPlatformNodeIds: async () => list == null ? null : new Set([
        ...list.flatMap(entry => entry.platformNodeId == null ? [] : [entry.platformNodeId]),
        ...history,
      ]),
      watchMasternodes: async () => [],
    }
    const walletSync = {
      getListedMasternodes: () => ({proTxHashes: new Set((list ?? []).map(({proTxHash}) => proTxHash).filter(hash => !gone.has(hash))), askedAt: 0, v24Active}),
      refreshListedMasternodes: () => undefined,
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
    discovery = new MasternodeDiscoveryProcess(masternodes, walletSync)
    previewHandler = new PreviewMasternodeRegistrationHandler(
      masternodes, wired.walletService, discovery,
    )
    registerHandler = new SignAndBroadcastMasternodeRegistrationHandler(
      masternodes, wired.walletService, walletSync, discovery,
    )
    updateRegistrarHandler = new UpdateMasternodeRegistrarHandler(
      masternodes, wired.walletService, walletSync, discovery,
    )
    updateServiceHandler = new UpdateMasternodeServiceHandler(
      masternodes, wired.walletService, walletSync, discovery,
    )
    revokeHandler = new RevokeMasternodeHandler(masternodes, wired.walletService, walletSync, discovery)
    masternodeIdentities = new MasternodeIdentityDAO(wired.knex)
  })

  const previewRegistration = (registration: MasternodeRegistration): Promise<MasternodeRegistrationPreview> =>
    previewHandler.handle(null as never, walletId, registration)

  it('references the collateral, signs with its key and pays the fee from other coins', async () => {
    const {tx, payload, fee} = await register()

    expect(payload.version).toBe(2)
    expect(payload.type).toBe(0)
    expect(payload.collateralOutpoint).toMatchObject({txId: 'cc'.repeat(32), vOut: 0})
    expect(tx.inputs.map(input => input.txId)).toEqual(['aa'.repeat(32)])
    expect(payload.inputsHash).toBe(tx.providerInputsHash())
    expect(payloadSigner(payload)).toBe(owned[0])
    expect(payload.getPayoutAddress('testnet')).toBe(owned[2])
    expect(payload.ipAddress).toBe('45.33.12.7')
    expect(payload.port).toBe(19999)
    expect(tx.outputs).toHaveLength(1)
    expect(fee).toBe(DASH - tx.outputs[0].satoshis)
    expect(fee).toBeGreaterThan(0n)
  })

  // A node not confirmed yet lists its voting and operator keys but no owner key.
  it('takes one index for all three keys, the lowest no listed node carries on any chain', async () => {
    list = [node('11'.repeat(32), {ownerAddress: null, votingAddress: key('voting', 0), operatorPublicKey: key('operator', 0)})]
    const {payload} = await register()

    expect(payload.getOwnerAddress('testnet')).toBe(key('owner', 1))
    expect(payload.pubKeyOperator).toBe(key('operator', 1))
    expect(payload.getVotingAddress('testnet')).toBe(key('voting', 1))
  })

  // Discovery runs once per service; a node that arrives in the list later must
  // still keep its operator key out of the next registration.
  it('skips an operator key the network carries after discovery ran', async () => {
    await previewRegistration(registration())
    list = [node('33'.repeat(32), {operatorPublicKey: key('operator', 0)})]

    const preview = await previewRegistration(registration())

    expect(preview.operatorPublicKey).toBe(key('operator', 1))
    expect(preview.operatorKeyIndex).toBe(1)
  })

  it('registers with the owner, voting and operator keys the caller supplies', async () => {
    const {payload} = await register({
      ownerAddress: key('owner', 7), votingAddress: key('voting', 7), operatorPublicKey: key('operator', 7).toUpperCase(),
    })

    expect(payload.getOwnerAddress('testnet')).toBe(key('owner', 7))
    expect(payload.getVotingAddress('testnet')).toBe(key('voting', 7))
    expect(payload.pubKeyOperator).toBe(key('operator', 7))
  })

  it('refuses a P2SH owner or voting key, a malformed operator key and one another node carries', async () => {
    const p2sh = Base58Check.encode(new Uint8Array([ADDRESS_PREFIX.testnet.p2sh, ...sdkUtils.addressToPublicKeyHash(owned[1])]))
    await expect(register({ownerAddress: p2sh})).rejects.toThrow('owner key must be a P2PKH address')
    await expect(register({votingAddress: p2sh})).rejects.toThrow('voting key must be a P2PKH address')
    await expect(register({operatorPublicKey: 'ff'.repeat(48)})).rejects.toThrow('Not a BLS public key')

    const taken = key('operator', 3)
    list = [node('22'.repeat(32), {operatorPublicKey: taken})]
    await expect(register({operatorPublicKey: taken})).rejects.toThrow('already uses this operator key')
    expect(broadcast).toEqual([])
  })

  it('carries the platform node id and ports an Evo is given', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const {payload} = await register({...EVO_FIELDS, platformNodeId: NODE_ID.toUpperCase()})

    expect(payload.type).toBe(1)
    expect(payload.platformNodeID).toBe(NODE_ID)
    expect([payload.platformP2PPort, payload.platformHTTPPort]).toEqual([36656, 1443])
  })

  it('stores the owner and voter identities Platform creates for an Evo', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const {tx} = await register({type: 'Evo', ...EVO_FIELDS})

    expect(await masternodeIdentities.getByWalletId(walletId)).toEqual(
      masternodeIdentityIds(tx.hash(), key('voting', 0)).map(({role, identifier}) => ({
        walletId, proTxHash: tx.hash(), role, identifier,
      })),
    )
  })

  it('stores no identities for a Regular registration', async () => {
    await register()
    expect(await masternodeIdentities.getByWalletId(walletId)).toEqual([])
  })

  // A node is in no list before it mines, so discovery has nothing to own yet.
  it('keeps a just-registered identity through the next discovery', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    await register({type: 'Evo', ...EVO_FIELDS})

    list = []
    await discovery.discover(walletId)

    expect(await masternodeIdentities.getByWalletId(walletId)).toHaveLength(2)
  })

  // Core reads a collateral from the UTXO set only, so peers drop the tx silently.
  it('refuses to sign a collateral still in the mempool', async () => {
    utxos[0] = {...utxo(owned[0], 1_000n * DASH, 'cc'.repeat(32)), height: 0, confirmations: 0}
    await expect(register()).rejects.toThrow('needs a confirmation')
    expect(broadcast).toEqual([])
  })

  it('previews a registration over a collateral still in the mempool, refusing only to sign it', async () => {
    utxos[0] = {...utxo(owned[0], 1_000n * DASH, 'cc'.repeat(32)), height: 0, confirmations: 0}

    const preview = await previewRegistration(registration())

    expect(preview.feeDuffs).toBeGreaterThan(0n)
    expect(preview.inputs.map(({reference}) => reference)).toEqual([`${'aa'.repeat(32)}:0`])
    await expect(registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)).rejects.toThrow('needs a confirmation')
    expect(broadcast).toEqual([])
  })

  it('refuses a collateral of the wrong amount for the type', async () => {
    await expect(register(EVO_FIELDS)).rejects.toThrow('exactly 4000 DASH')
    expect(broadcast).toEqual([])
  })

  it('derives a platform node id when the registration leaves it out', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const {payload} = await register(EVO_FIELDS)
    const [key] = await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId)

    expect(payload.platformNodeID).toBe(bytesToHex(platformNodeId(key.publicKey)))
    expect((await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId))[0].used).toBe(true)
  })

  it('skips a platform node id the wallet history carries', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const keys = await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId)
    history = new Set([bytesToHex(platformNodeId(keys[0].publicKey))])

    const {payload} = await register(EVO_FIELDS)

    expect(payload.platformNodeID).toBe(bytesToHex(platformNodeId(keys[1].publicKey)))
    expect((await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId)).slice(0, 2).map(({used}) => used))
      .toEqual([true, true])
  })

  it('gives a second node in the same session the next platform key', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const keys = await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId)

    const first = await register(EVO_FIELDS)
    const second = await register(EVO_FIELDS)

    expect([first.payload.platformNodeID, second.payload.platformNodeID])
      .toEqual([bytesToHex(platformNodeId(keys[0].publicKey)), bytesToHex(platformNodeId(keys[1].publicKey))])
  })

  it('refuses a supplied platform node id the history carries', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    history = new Set([NODE_ID])

    await expect(register({...EVO_FIELDS, platformNodeId: NODE_ID}))
      .rejects.toThrow('already uses this platform node id')
  })

  it('refuses a supplied platform node id this wallet already used', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    const [key] = await wired.masternodeKeyDAO.getPlatformNodeKeys(walletId)
    await wired.masternodeKeyDAO.markPlatformNodeKeysUsed(walletId, [key.keyIndex])

    await expect(register({...EVO_FIELDS, platformNodeId: bytesToHex(platformNodeId(key.publicKey))}))
      .rejects.toThrow('already uses this platform node id')
  })

  it('refuses to derive a platform node id before any list has arrived', async () => {
    utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
    list = null

    await expect(register(EVO_FIELDS)).rejects.toThrow('has not arrived')
  })

  it('refuses a coin that already backs a masternode', async () => {
    list = [node('22'.repeat(32), {collateralTxid: 'cc'.repeat(32), collateralVout: 0, collateralAddress: owned[0]})]
    await expect(register()).rejects.toThrow('already a masternode collateral')
  })

  it('refuses before any list has arrived to tell which keys are free', async () => {
    list = null
    await expect(register()).rejects.toThrow('has not arrived')
  })

  describe('previewRegistration', () => {
    it('resolves the payload and the fee without a password or a broadcast', async () => {
      const preview = await previewRegistration(registration())

      expect(preview).toMatchObject({
        type: 'Regular',
        collateral: {txid: 'cc'.repeat(32), vout: 0},
        ownerAddress: key('owner', 0),
        votingAddress: key('voting', 0),
        operatorPublicKey: key('operator', 0),
        serviceAddress: '45.33.12.7:19999',
        payoutAddress: owned[2],
        operatorReward: 0,
        platformNodeId: null,
        platformP2PPort: null,
        platformHttpPort: null,
        ownerKeyIndex: 0,
        votingKeyIndex: 0,
        operatorKeyIndex: 0,
      })
      expect(preview.feeDuffs).toBeGreaterThan(0n)
      expect(preview.inputs.map(({address, reference}) => [address, reference]))
        .toEqual([[owned[1], `${'aa'.repeat(32)}:0`]])
      expect(preview.outputs).toHaveLength(1)
      expect(preview.outputs[0]).toMatchObject({role: 'change', unit: 'duffs', amount: DASH - preview.feeDuffs})
      expect(broadcast).toEqual([])

      const tx = Transaction.fromHex(preview.unsignedHex)
      const payload = tx.extraPayload as ProRegTX
      expect(tx.type).toBe(1)
      expect(payload.getOwnerAddress('testnet')).toBe(key('owner', 0))
      expect(payload.getVotingAddress('testnet')).toBe(key('voting', 0))
      expect(payload.pubKeyOperator).toBe(key('operator', 0))
      expect(payload.getPayoutAddress('testnet')).toBe(owned[2])
      expect(payload.payloadSig).toBe('')
    })

    it('prices the transaction register broadcasts', async () => {
      const preview = await previewRegistration(registration())
      const {tx, payload, fee} = await register()

      expect(preview.feeDuffs).toBe(fee)
      expect(preview.inputs.map(({reference}) => reference)).toEqual(tx.inputs.map(({txId, vOut}) => `${txId}:${vOut}`))
      const previewed = (Transaction.fromHex(preview.unsignedHex).extraPayload as ProRegTX)
      expect(previewed.payloadHash()).toEqual(payload.payloadHash())
    })

    it('previews supplied keys without a wallet index', async () => {
      const preview = await previewRegistration(registration({
        ownerAddress: key('owner', 7), votingAddress: key('voting', 7), operatorPublicKey: key('operator', 7),
      }))

      expect(preview).toMatchObject({
        ownerAddress: key('owner', 7),
        votingAddress: key('voting', 7),
        operatorPublicKey: key('operator', 7),
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
      })
    })

    it('reports the fields the payload carries, not the request spelling', async () => {
      utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
      const preview = await previewRegistration(registration({
        ...EVO_FIELDS, platformNodeId: NODE_ID.toUpperCase(),
      }))

      expect(preview.platformNodeId).toBe(NODE_ID)
    })

    // The sign step refuses an unconfirmed input, so selecting one would return
    // a transaction the wallet can never broadcast.
    it('leaves an unconfirmed coin out of the fee selection', async () => {
      utxos[1] = {...utxos[1], height: 0, confirmations: 0}

      await expect(previewRegistration(registration())).rejects.toThrow('No spendable funds')
    })

    it('draws the fee from the source the caller names', async () => {
      utxos = [
        utxo(owned[0], 1_000n * DASH, 'cc'.repeat(32)),
        utxo(owned[1], 5n * DASH, 'aa'.repeat(32)),
        utxo(owned[2], 100n * DASH, 'ee'.repeat(32)),
      ]

      const preview = await previewRegistration(registration({
        fundingSource: {kind: 'address', address: owned[1]},
      }))

      expect(preview.inputs.map(({reference}) => reference)).toEqual([`${'aa'.repeat(32)}:0`])
    })
  })

  describe('signAndBroadcastRegistration', () => {
    it('signs the bytes the preview returned', async () => {
      const preview = await previewRegistration(registration())
      const result = await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
      const tx = Transaction.fromHex(broadcast.at(-1)!)

      expect(result.proTxHash).toBe(tx.hash())
      expect(result.fee).toBe(preview.feeDuffs)
      expect(payloadSigner(tx.extraPayload as ProRegTX)).toBe(owned[0])
    })

    it('refuses bytes that no longer match what the wallet would build', async () => {
      const preview = await previewRegistration(registration())
      const forged = Transaction.fromHex(preview.unsignedHex)
      ;(forged.extraPayload as ProRegTX).inputsHash = '00'.repeat(32)

      await expect(registerHandler.handle(null as never, walletId, forged.hex(), PASSWORD))
        .rejects.toThrow('does not match')
      expect(broadcast).toEqual([])
    })

    it('refuses a second output or one that does not pay this wallet', async () => {
      const preview = await previewRegistration(registration())
      const stranger = sdkUtils.publicKeyHashToAddress(new Uint8Array(20).fill(7), 'testnet')

      const extra = Transaction.fromHex(preview.unsignedHex)
      const output = new Output(DASH / 2n)
      output.generateP2PKH(stranger)
      extra.addOutput(output)
      await expect(registerHandler.handle(null as never, walletId, extra.hex(), PASSWORD))
        .rejects.toThrow('pays its change and nothing else')

      const swapped = Transaction.fromHex(preview.unsignedHex)
      swapped.outputs[0].script = p2pkhScript(stranger)
      await expect(registerHandler.handle(null as never, walletId, swapped.hex(), PASSWORD))
        .rejects.toThrow("not this wallet's")

      const burned = Transaction.fromHex(preview.unsignedHex)
      burned.outputs = []
      await expect(registerHandler.handle(null as never, walletId, burned.hex(), PASSWORD))
        .rejects.toThrow('fee does not match')
      expect(broadcast).toEqual([])
    })

    it('refuses a transaction that is not a registration', async () => {
      await expect(registerHandler.handle(null as never, walletId, 'not hex', PASSWORD)).rejects.toThrow('Not a transaction')
      await expect(registerHandler.handle(null as never, walletId, new Transaction().hex(), PASSWORD)).rejects.toThrow('Not a registration')
    })

    // A custom-fee preview can quote below the relay floor; signing has to
    // refuse it rather than broadcast a transaction peers will not relay.
    it('refuses a fee below the relay minimum', async () => {
      const preview = await previewRegistration(registration())
      const payload = Transaction.fromHex(preview.unsignedHex).extraPayload as ProRegTX
      const quoted = coreFeeDuffsFor(
        Preferences.default().general.coreFeeMultiplier, 1, 1, false, payload.signedSize())
      expect(quoted).toBeLessThan(MIN_RELAY_FEE_DUFFS)

      utxos[1] = utxo(owned[1], quoted, 'aa'.repeat(32))
      const tx = new Transaction(
        undefined, undefined, undefined, 3, TransactionType.TRANSACTION_PROVIDER_REGISTER, payload)
      tx.addInput(new Input('aa'.repeat(32), 0, p2pkhScript(owned[1]), SEQUENCE_FINAL))
      payload.inputsHash = tx.providerInputsHash()

      await expect(registerHandler.handle(null as never, walletId, tx.hex(), PASSWORD))
        .rejects.toThrow('fee does not match')
      expect(broadcast).toEqual([])
    })
  })

  describe('internal collateral', () => {
    const COLLATERAL = 'cc'.repeat(32)
    const funding = (satoshis = 1_500n * DASH): UTXO => utxo(owned[0], satoshis, COLLATERAL)
    const selfCollateral = (fields: Partial<MasternodeRegistration> = {}): MasternodeRegistration =>
      registration({collateral: null, ...fields})

    it('previews and signs a registration that pays its own collateral', async () => {
      utxos = [funding()]
      const preview = await previewRegistration(selfCollateral())

      expect(preview).toMatchObject({
        collateral: {txid: '0'.repeat(64), vout: 0},
        internalCollateral: true,
        ownerAddress: key('owner', 0),
        votingAddress: key('voting', 0),
        operatorPublicKey: key('operator', 0),
      })
      expect(preview.collateralAddress).not.toBeNull()
      expect(preview.collateralAddress).not.toBe(owned[2])
      expect(preview.outputs[0]).toMatchObject({
        role: 'recipient',
        address: preview.collateralAddress,
        amount: 1_000n * DASH,
        unit: 'duffs',
      })
      expect(preview.outputs[1]).toMatchObject({role: 'change', amount: 500n * DASH - preview.feeDuffs})
      expect(preview.inputs.map(({reference}) => reference)).toEqual([`${'cc'.repeat(32)}:0`])
      expect(broadcast).toEqual([])

      const result = await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
      const tx = Transaction.fromHex(broadcast.at(-1)!)
      const payload = tx.extraPayload as ProRegTX

      expect(result.proTxHash).toBe(tx.hash())
      expect(result.fee).toBe(preview.feeDuffs)
      expect(payload.hasExternalCollateral()).toBe(false)
      expect(payload.payloadSig).toBe('')
      expect(payload.collateralOutpoint).toMatchObject({txId: '0'.repeat(64), vOut: 0})
      expect(payload.inputsHash).toBe(tx.providerInputsHash())
      expect(tx.outputs[0].satoshis).toBe(1_000n * DASH)
      expect(tx.outputs[0].script.getAddress('testnet')).toBe(preview.collateralAddress)
      expect(tx.outputs[1].satoshis).toBe(500n * DASH - result.fee)
    })

    it('uses the type\'s collateral amount and keeps the Evo platform fields', async () => {
      utxos = [funding(5_000n * DASH)]
      const preview = await previewRegistration(selfCollateral({
        ...EVO_FIELDS,
        platformNodeId: NODE_ID,
        serviceAddress: '45.33.12.8:19999',
      }))

      expect(preview.outputs[0]).toMatchObject({amount: 4_000n * DASH})
      const result = await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
      const tx = Transaction.fromHex(broadcast.at(-1)!)
      const payload = tx.extraPayload as ProRegTX

      expect(result.proTxHash).toBe(tx.hash())
      expect(payload.type).toBe(1)
      expect(payload.platformNodeID).toBe(NODE_ID)
      expect(tx.outputs[0].satoshis).toBe(4_000n * DASH)
    })

    it('combines coins to cover the collateral and its fee', async () => {
      utxos = [
        funding(600n * DASH),
        utxo(owned[1], 500n * DASH, 'dd'.repeat(32)),
      ]

      const preview = await previewRegistration(selfCollateral())

      expect(preview.inputs.map(({reference}) => reference))
        .toEqual([`${'cc'.repeat(32)}:0`, `${'dd'.repeat(32)}:0`])
      expect(preview.outputs[0]).toMatchObject({amount: 1_000n * DASH})
      expect(preview.outputs[1]).toMatchObject({role: 'change'})
    })

    it('funds from the address the caller names', async () => {
      utxos = [
        funding(),
        utxo(owned[2], 5_000n * DASH, 'ee'.repeat(32)),
      ]

      const preview = await previewRegistration(selfCollateral({
        fundingSource: {kind: 'address', address: owned[0]},
      }))

      expect(preview.inputs.map(({reference}) => reference)).toEqual([`${'cc'.repeat(32)}:0`])
      await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
      expect(Transaction.fromHex(broadcast.at(-1)!).inputs.map(({txId}) => txId))
        .toEqual(['cc'.repeat(32)])
    })

    it('spends the outpoints the caller names', async () => {
      utxos = [
        funding(600n * DASH),
        utxo(owned[1], 500n * DASH, 'dd'.repeat(32)),
        utxo(owned[2], 5_000n * DASH, 'ee'.repeat(32)),
      ]

      const preview = await previewRegistration(selfCollateral({
        fundingSource: {kind: 'outpoints', outpoints: [
          {txid: 'cc'.repeat(32), vout: 0},
          {txid: 'dd'.repeat(32), vout: 0},
        ]},
      }))

      expect(preview.inputs.map(({reference}) => reference))
        .toEqual([`${'cc'.repeat(32)}:0`, `${'dd'.repeat(32)}:0`])
    })

    it('refuses an unknown funding source', async () => {
      utxos = [funding()]
      await expect(previewRegistration(selfCollateral({
        fundingSource: {kind: 'bogus'} as never,
      }))).rejects.toThrow('Unknown funding source')
    })

    it('refuses a collateral output that is not the exact amount', async () => {
      utxos = [funding()]
      const preview = await previewRegistration(selfCollateral())
      const tampered = Transaction.fromHex(preview.unsignedHex)
      tampered.outputs[0].satoshis = 999n * DASH

      await expect(registerHandler.handle(null as never, walletId, tampered.hex(), PASSWORD))
        .rejects.toThrow('collateral output must be exactly')
      expect(broadcast).toEqual([])
    })

    it('refuses a collateral output that does not pay this wallet', async () => {
      utxos = [funding()]
      const preview = await previewRegistration(selfCollateral())
      const tampered = Transaction.fromHex(preview.unsignedHex)
      tampered.outputs[0].script = p2pkhScript(key('owner', 7))

      await expect(registerHandler.handle(null as never, walletId, tampered.hex(), PASSWORD))
        .rejects.toThrow('does not pay an address of this wallet')
      expect(broadcast).toEqual([])
    })

    it('refuses a collateral output that pays the payout address', async () => {
      utxos = [funding()]
      const preview = await previewRegistration(selfCollateral())
      const tampered = Transaction.fromHex(preview.unsignedHex)
      tampered.outputs[0].script = p2pkhScript(owned[2])

      await expect(registerHandler.handle(null as never, walletId, tampered.hex(), PASSWORD))
        .rejects.toThrow('collateral address may not be the owner, voting or payout address')
      expect(broadcast).toEqual([])
    })

    // The provider need not return the unconfirmed collateral output, but the
    // pending row still has to keep its keys and outpoint claimed.
    it('keeps an unconfirmed internal collateral claimed', async () => {
      utxos = [funding()]
      const first = await previewRegistration(selfCollateral())
      const result = await registerHandler.handle(null as never, walletId, first.unsignedHex, PASSWORD)
      await recordPending(broadcast.at(-1)!)

      utxos = [utxo(owned[1], 1_500n * DASH, 'dd'.repeat(32))]
      const second = await previewRegistration(selfCollateral({
        serviceAddress: '45.33.12.9:19999',
      }))
      expect(second).toMatchObject({ownerKeyIndex: 1, votingKeyIndex: 1, operatorKeyIndex: 1})

      await expect(previewRegistration(selfCollateral()))
        .rejects.toThrow('pending registration already uses this service address')

      utxos = [
        utxo(owned[0], 1_000n * DASH, result.proTxHash),
        utxo(owned[1], DASH, 'aa'.repeat(32)),
      ]
      await expect(previewRegistration(registration({
        collateral: {txid: result.proTxHash, vout: 0},
        serviceAddress: '45.33.12.9:19999',
      }))).rejects.toThrow('pending registration already uses this collateral')
    })
  })

  describe('pending registrations', () => {
    const CC = 'cc'.repeat(32)
    const DD = 'dd'.repeat(32)
    const AA = 'aa'.repeat(32)
    const BB = 'bb'.repeat(32)
    const SERVICE = '45.33.12.8:19999'
    const NEW_SERVICE = '45.33.12.9:19999'
    const collateral = (address: string, txid: string, duffs = 1_000n * DASH) => utxo(address, duffs, txid)
    const fee = (txid = AA) => utxo(owned[1], DASH, txid)
    // CC is the registration's collateral; DD backs the pending node.
    const live = (duffs = 1_000n * DASH) => [collateral(owned[0], CC, duffs), collateral(owned[2], DD, duffs), fee(BB)]
    const newOnDd = () => [collateral(owned[2], DD), fee(BB)]

    // A locally broadcast registration still in the mempool claims its one key
    // index, service address and collateral just like a listed node does.
    async function recordPendingPreview(
      serviceAddress = SERVICE,
      options: {isLocal?: boolean; operatorPublicKey?: string | null; evo?: boolean} = {},
    ): Promise<string> {
      const {isLocal = true, operatorPublicKey = null, evo = false} = options
      utxos = [collateral(owned[2], DD, evo ? 4_000n * DASH : 1_000n * DASH), fee()]
      const pending = await previewRegistration(registration({
        ...(evo ? EVO_FIELDS : {}),
        collateral: {txid: DD, vout: 0},
        serviceAddress,
        operatorPublicKey,
        platformNodeId: evo ? NODE_ID : null,
      }))
      return recordPending(pending.unsignedHex, isLocal)
    }

    it('skips keys a pending registration took', async () => {
      await recordPendingPreview()
      utxos = live()

      const preview = await previewRegistration(registration())
      expect(preview).toMatchObject({ownerKeyIndex: 1, votingKeyIndex: 1, operatorKeyIndex: 1})
      expect(preview.inputs.map(({reference}) => reference)).toEqual([`${BB}:0`])

      const result = await registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD)
      expect(result.proTxHash).toBe(Transaction.fromHex(broadcast.at(-1)!).hash())
    })

    // A supplied operator key costs the pending node no wallet index there, but
    // its owner and voting keys still take the index the wallet would reuse.
    it('skips an index a pending registration took on owner and voting', async () => {
      await recordPendingPreview(SERVICE, {operatorPublicKey: key('operator', 7)})
      utxos = live()

      const preview = await previewRegistration(registration())
      expect(preview).toMatchObject({ownerKeyIndex: 1, votingKeyIndex: 1, operatorKeyIndex: 1})

      const supplied = await previewRegistration(registration({operatorPublicKey: key('operator', 9)}))
      expect(supplied).toMatchObject({ownerKeyIndex: 1, votingKeyIndex: 1, operatorKeyIndex: null})
    })

    it('refuses a service address or collateral a pending registration holds', async () => {
      await recordPendingPreview()
      utxos = live()

      await expect(previewRegistration(registration({serviceAddress: SERVICE})))
        .rejects.toThrow('pending registration already uses this service address')
      await expect(previewRegistration(registration({serviceAddress: ` ${SERVICE} `})))
        .rejects.toThrow('pending registration already uses this service address')

      utxos = newOnDd()
      await expect(previewRegistration(registration({
        collateral: {txid: DD, vout: 0},
        serviceAddress: NEW_SERVICE,
      }))).rejects.toThrow('pending registration already uses this collateral')
    })

    it('refuses to sign a preview that became a pending registration', async () => {
      const preview = await previewRegistration(registration())
      await recordPending(preview.unsignedHex)

      await expect(registerHandler.handle(null as never, walletId, preview.unsignedHex, PASSWORD))
        .rejects.toThrow('pending registration already uses this collateral')
      expect(broadcast).toEqual([])
    })

    // A moved collateral spends the old outpoint, so the old registration can
    // never be mined and its keys are free again.
    it('ignores a pending registration whose collateral was spent', async () => {
      await recordPendingPreview()
      utxos = [collateral(owned[0], CC), fee(BB)]

      const preview = await previewRegistration(registration())
      expect(preview).toMatchObject({ownerKeyIndex: 0, votingKeyIndex: 0, operatorKeyIndex: 0})
    })

    // Another peer's tx can pay this wallet without being ours to rely on.
    it('ignores a pending registration this wallet did not broadcast', async () => {
      await recordPendingPreview(NEW_SERVICE, {isLocal: false})
      utxos = newOnDd()

      const preview = await previewRegistration(registration({
        collateral: {txid: DD, vout: 0},
        serviceAddress: NEW_SERVICE,
      }))
      expect(preview).toMatchObject({ownerKeyIndex: 0, votingKeyIndex: 0, operatorKeyIndex: 0})
    })

    // Production stores the signed bytes, not the preview, so parse those.
    it('claims keys from the signed broadcast', async () => {
      const first = await previewRegistration(registration())
      await registerHandler.handle(null as never, walletId, first.unsignedHex, PASSWORD)
      await recordPending(broadcast.at(-1)!)
      utxos = live()

      const second = await previewRegistration(registration({
        collateral: {txid: DD, vout: 0},
        serviceAddress: NEW_SERVICE,
      }))
      expect(second).toMatchObject({ownerKeyIndex: 1, votingKeyIndex: 1, operatorKeyIndex: 1})
      expect(second.inputs.map(({reference}) => reference)).toEqual([`${BB}:0`])
    })

    it('refuses a supplied operator key a pending registration holds', async () => {
      await recordPendingPreview(SERVICE, {operatorPublicKey: key('operator', 7)})
      utxos = live()

      await expect(previewRegistration(registration({operatorPublicKey: key('operator', 7)})))
        .rejects.toThrow('pending registration already uses this operator key')
    })

    it('refuses a platform node id a pending registration holds', async () => {
      await recordPendingPreview(SERVICE, {evo: true})
      utxos = live(4_000n * DASH)

      await expect(previewRegistration(registration({
        ...EVO_FIELDS,
        platformNodeId: NODE_ID,
        serviceAddress: NEW_SERVICE,
      }))).rejects.toThrow('pending registration already uses this platform node id')
    })
  })
  describe('updateRegistrar', () => {
    const PRO_TX_HASH = '11'.repeat(32)
    const KEEP: MasternodeRegistrarUpdate = {operator: {kind: 'keep'}, voting: {kind: 'keep'}, payoutAddress: null}

    beforeEach(() => {
      list = [node(PRO_TX_HASH, {
        collateralTxid: 'cc'.repeat(32), collateralAddress: owned[0], payeeAddress: owned[2],
        ownerAddress: key('owner', 0), votingAddress: key('voting', 0), operatorPublicKey: key('operator', 0),
      })]
    })

    async function update(fields: Partial<MasternodeRegistrarUpdate>): Promise<{tx: Transaction; payload: ProUpRegTx}> {
      const result = await updateRegistrarHandler.handle(null as never, walletId, PRO_TX_HASH, {...KEEP, ...fields}, PASSWORD)
      const tx = Transaction.fromHex(broadcast.at(-1)!)
      expect(result.txid).toBe(tx.hash())
      return {tx, payload: tx.extraPayload as ProUpRegTx}
    }

    it('restates the kept keys, signs with the owner key and leaves the collateral unspent', async () => {
      const {tx, payload} = await update({payoutAddress: owned[1]})

      expect(tx.type).toBe(3)
      expect(payload.version).toBe(2)
      expect(payload.proTxHash).toBe(PRO_TX_HASH)
      expect(payload.pubKeyOperator).toBe(key('operator', 0))
      expect(payload.keyIdVoting).toBe(keyIdOf(key('voting', 0)))
      expect(payload.scriptPayout.getAddress('testnet')).toBe(owned[1])
      expect(payloadSigner(payload)).toBe(key('owner', 0))
      expect(tx.inputs.map(input => input.txId)).toEqual(['aa'.repeat(32)])
      expect(payload.inputsHash).toBe(tx.providerInputsHash())
    })

    it('keeps the current payout when none is passed', async () => {
      const {payload} = await update({})
      expect(payload.scriptPayout.getAddress('testnet')).toBe(owned[2])
    })

    it('signs with an owner key held on a receive address', async () => {
      const [{address}] = (await wired.addressDAO.getAddressesByWalletId(walletId)).receiving
      list = [node(PRO_TX_HASH, {
        collateralTxid: 'cc'.repeat(32), collateralAddress: owned[0], payeeAddress: owned[2],
        ownerAddress: address, votingAddress: key('voting', 0), operatorPublicKey: key('operator', 0),
      })]
      const {payload} = await update({})

      expect(payloadSigner(payload)).toBe(address)
    })

    it('rotates to the lowest wallet keys no listed node carries', async () => {
      const {payload} = await update({operator: {kind: 'wallet'}, voting: {kind: 'wallet'}})
      expect(payload.pubKeyOperator).toBe(key('operator', 1))
      expect(payload.keyIdVoting).toBe(keyIdOf(key('voting', 1)))
    })

    it('refuses an external operator key another node carries', async () => {
      const taken = bytesToHex(bls12_381.G1.Point.BASE.multiply(7n).toBytes(true))
      list!.push(node('22'.repeat(32), {operatorPublicKey: taken}))
      await expect(updateRegistrarHandler.handle(null as never, walletId, PRO_TX_HASH, {...KEEP, operator: {kind: 'external', publicKey: taken}}, PASSWORD))
        .rejects.toThrow('already uses this operator key')
      expect(broadcast).toEqual([])
    })

    it('refuses a node whose owner key the wallet does not derive', async () => {
      list = [node(PRO_TX_HASH, {votingAddress: key('voting', 0)})]
      await expect(updateRegistrarHandler.handle(null as never, walletId, PRO_TX_HASH, KEEP, PASSWORD)).rejects.toThrow("owner key")
    })

    it('refuses a shared node, whose updates need every share owner', async () => {
      list = [node(PRO_TX_HASH, {ownerAddress: null, isShared: true, shares: [
        {ownerAddress: key('owner', 0), amountDuffs: 20000000000n},
        {ownerAddress: 'Xother', amountDuffs: 80000000000n},
      ]})]
      await expect(updateRegistrarHandler.handle(null as never, walletId, PRO_TX_HASH, KEEP, PASSWORD)).rejects.toThrow('every share owner')
      expect(broadcast).toEqual([])
    })

    it('refuses a payout to the voting key', async () => {
      await expect(updateRegistrarHandler.handle(null as never, walletId, PRO_TX_HASH, {...KEEP, payoutAddress: key('voting', 0)}, PASSWORD))
        .rejects.toThrow('may not pay the owner or voting key')
    })
  })
  describe('operator transactions', () => {
    const PRO_TX_HASH = '33'.repeat(32)
    const SERVICE: MasternodeServiceUpdate = {
      serviceAddress: '45.33.12.9:19999', operatorPayoutAddress: null, platformNodeId: null, platformP2PPort: null, platformHttpPort: null,
    }

    const operated = (fields: Partial<NetworkMasternode> = {}): NetworkMasternode => node(PRO_TX_HASH, {
      collateralTxid: 'cc'.repeat(32), collateralAddress: owned[0], operatorPublicKey: key('operator', 0), ...fields,
    })

    const signedByOperator = (payload: ProUpServTx | ProUpRevTx): boolean =>
      bls.blsVerify(hexToBytes(payload.payloadSig), payload.payloadHash(), hexToBytes(key('operator', 0)))

    const lastBroadcast = (): Transaction => Transaction.fromHex(broadcast.at(-1)!)

    it('restates a Regular service at v2, signed by the operator key', async () => {
      list = [operated()]
      const result = await updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, SERVICE, PASSWORD)
      const tx = lastBroadcast()
      const payload = tx.extraPayload as ProUpServTx

      expect(tx.type).toBe(2)
      expect(result.fee).toBe(1_000n)
      expect([payload.version, payload.type, payload.proTxHash]).toEqual([2, 0, PRO_TX_HASH])
      expect([payload.ipAddress, payload.port]).toEqual(['45.33.12.9', 19999])
      expect(payload.scriptOperatorPayout.bytes()).toHaveLength(0)
      expect(signedByOperator(payload)).toBe(true)
      expect(tx.inputs.map(input => input.txId)).toEqual(['aa'.repeat(32)])
    })

    it('keeps an Evo service at v2 with its ports as fields until v24 is active', async () => {
      v24Active = false
      utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
      list = [operated({type: 'Evo'})]
      await updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, {
        ...SERVICE, platformNodeId: NODE_ID, platformP2PPort: 36656, platformHttpPort: 1443,
      }, PASSWORD)
      const payload = lastBroadcast().extraPayload as ProUpServTx

      expect([payload.version, payload.platformP2PPort, payload.platformHTTPPort]).toEqual([2, 36656, 1443])
    })

    it('puts an Evo service and its platform endpoints in v3 netInfo once v24 is active', async () => {
      utxos[0] = utxo(owned[0], 4_000n * DASH, 'cc'.repeat(32))
      list = [operated({type: 'Evo'})]
      await updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, {
        ...SERVICE, platformNodeId: NODE_ID, platformP2PPort: 36656, platformHttpPort: 1443,
      }, PASSWORD)
      const payload = lastBroadcast().extraPayload as ProUpServTx

      expect([payload.version, payload.type, payload.platformNodeID]).toEqual([3, 1, NODE_ID])
      expect(payload.netInfo!.getPrimary(1)).toBe('45.33.12.9:36656')
      expect(payload.netInfo!.getPrimary(2)).toBe('45.33.12.9:1443')
      expect(signedByOperator(payload)).toBe(true)
    })

    it('refuses a node whose operator key the wallet does not derive', async () => {
      list = [operated({operatorPublicKey: 'ff'.repeat(48), ownerAddress: key('owner', 0)})]
      await expect(updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, SERVICE, PASSWORD)).rejects.toThrow('operator key')
      await expect(revokeHandler.handle(null as never, walletId, PRO_TX_HASH, 'termination', PASSWORD)).rejects.toThrow('operator key')
      expect(broadcast).toEqual([])
    })

    // ProUpServTx is signed by the operator key alone, so a shared node's
    // service update is the same transaction a solo node's is.
    it('updates a shared node\'s service with its operator key', async () => {
      list = [operated({ownerAddress: null, isShared: true, shares: [
        {ownerAddress: 'Xother1', amountDuffs: 60000000000n},
        {ownerAddress: 'Xother2', amountDuffs: 40000000000n},
      ]})]
      await updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, SERVICE, PASSWORD)
      const tx = lastBroadcast()
      const payload = tx.extraPayload as ProUpServTx

      expect(tx.type).toBe(2)
      expect([payload.version, payload.type, payload.proTxHash]).toEqual([2, 0, PRO_TX_HASH])
      expect([payload.ipAddress, payload.port]).toEqual(['45.33.12.9', 19999])
      expect(signedByOperator(payload)).toBe(true)
    })

    it('updates a shared node\'s service with an imported operator key', async () => {
      const secret = bls.deriveOperatorSecretKey(new Uint8Array(32).fill(3), 'testnet', 0)
      const publicKey = bytesToHex(bls.blsPublicKey(secret))
      const encrypted = await withUnlockedWallet(wired.walletDAO, walletId, PASSWORD, async ({seed}) =>
        encryptImportedKey(bytesToHex(secret), seed))
      await wired.masternodeKeyDAO.saveImportedKey(walletId, {role: 'operator', publicKey}, encrypted)

      list = [operated({operatorPublicKey: publicKey, ownerAddress: null, isShared: true, shares: [
        {ownerAddress: 'Xother1', amountDuffs: 60000000000n},
        {ownerAddress: 'Xother2', amountDuffs: 40000000000n},
      ]})]
      await updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, SERVICE, PASSWORD)
      const payload = lastBroadcast().extraPayload as ProUpServTx

      expect(bls.blsVerify(hexToBytes(payload.payloadSig), payload.payloadHash(), hexToBytes(publicKey))).toBe(true)
    })

    it('refuses to revoke a shared node, which every share owner would have to restore', async () => {
      list = [operated({ownerAddress: null, isShared: true, shares: [
        {ownerAddress: 'Xother1', amountDuffs: 60000000000n},
        {ownerAddress: 'Xother2', amountDuffs: 40000000000n},
      ]})]
      await expect(revokeHandler.handle(null as never, walletId, PRO_TX_HASH, 'termination', PASSWORD)).rejects.toThrow('every share owner')
      expect(broadcast).toEqual([])
    })

    it('revokes with the reason code, signed by the operator key', async () => {
      list = [operated()]
      await revokeHandler.handle(null as never, walletId, PRO_TX_HASH, 'changeOfKeys', PASSWORD)
      const tx = lastBroadcast()
      const payload = tx.extraPayload as ProUpRevTx

      expect(tx.type).toBe(4)
      expect([payload.version, payload.proTxHash, payload.reason]).toEqual([2, PRO_TX_HASH, 3])
      expect(payload.inputsHash).toBe(tx.providerInputsHash())
      expect(signedByOperator(payload)).toBe(true)
    })

    // Core's BadPort: peers would fetch it and drop it without a word.
    it('refuses mainnet\'s port on testnet before unlocking anything', async () => {
      list = [operated()]
      await expect(updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, {...SERVICE, serviceAddress: '1.2.3.4:9999'}, 'wrong password'))
        .rejects.toThrow("Port 9999 is mainnet's")
      expect(broadcast).toEqual([])
    })

    it('refuses to revoke a node the network list no longer carries', async () => {
      list = [operated()]
      gone.add(PRO_TX_HASH)
      await expect(revokeHandler.handle(null as never, walletId, PRO_TX_HASH, 'termination', PASSWORD)).rejects.toThrow("network's masternode list does not carry")
      await expect(updateServiceHandler.handle(null as never, walletId, PRO_TX_HASH, SERVICE, PASSWORD)).rejects.toThrow("network's masternode list does not carry")
      expect(broadcast).toEqual([])
    })

    it('refuses an unknown revocation reason', async () => {
      list = [operated()]
      await expect(revokeHandler.handle(
        null as never, walletId, PRO_TX_HASH, 'bored' as never, PASSWORD,
      )).rejects.toThrow('Unknown revocation reason')
    })
  })
})
