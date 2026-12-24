import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {MnType, SimplifiedMNListEntry} from 'dash-core-p2p'
import {Input, Output, Script, Transaction} from 'dash-core-sdk'
import {ProviderRegistry} from '../../src/main/p2p/sync/providerRegistry'
import type {ChainStore} from '../../src/main/p2p/store/ChainStore'
import type {PoolService} from '../../src/main/p2p/net/PoolService'
import type {ProviderRegistration} from '../../src/main/p2p/types/masternodeList'
import type {NetworkMasternode} from '../../src/main/src/types/Masternode'
import type {Network} from '../../src/main/src/types/Network'
import {displayHexToWire} from '../../src/main/p2p/utils/byteOrder'
import {hashHeaderRaw} from '../../src/main/p2p/utils/pow'

const EVO = '8e11eb784883d3dc9d0d74a74633f067dc61c408dfdee49b8f93bb161f2916c0'
const EVO_TX = '03000100016ebca7f8c2852d1034b37fa4e464d6710dd952acad4f252752d9fb703bed2928200000006a47304402202ec687b9f4e8f8047690521d18196644b33b8310f64f854c0b05d2a2d90010380220120fefc98587fc0fe66a89727b1b9bb3880f7fd382148bd35be25e09d2287f760121020a25e4e16b91a17a5ef5627755d9cb81f1cd6d84026262f94ce0f4a4f2cb829dfeffffff01307af505000000001976a914f53e3ff160dab7ec3cc2a6b0afa6dd8d36e3879488ac00000000fd2a01020001000000593aaec65459ca9a97bd34b2657c8201ae83952d062715ba3af0d4255e54e86c2000000000000000000000000000ffff34599a304e1f0063eb51fcfd121e6c3eae23b90b26cd1100217b8160877a911d8bb7d1e75e2320e98cc3233c1f6972cb642424bfcec7c182c56d2c0ebb59e45f788f4d5dbfa2ebff3e3a0063eb51fcfd121e6c3eae23b90b26cd1100217b00001976a914c69a0bda7daaae481be8def95e5f347a1d00a4b488acddb1df193e8da1e028e7985d096ac11e8f38e5f85df16508487ff4ec434af2ae357cb7f558f264c99460327d48066e197c70576d308fa305412084722e83388b959b26cca1ef4aef3106b849f91e1d345c620cafece7b97426164dce31a56ca0736608b0b8ba6969a6c91e763d13db90bd9b213f7bd2a36f8ea5'
const REGISTERED = 850334
const CONFIRMED_HASH = 'ab'.repeat(32)
const TIP = 900000

const headerAt = (height: number): Uint8Array => new Uint8Array(80).fill(height % 251)

class FakeStore {
  network: Network = 'testnet'
  registrations = new Map<string, ProviderRegistration>()
  getHeaderByHeight = async (height: number): Promise<Uint8Array | null> => headerAt(height)
  // confirmedHash → its height; testnet confirms one block above the registration.
  confirmed = new Map([[CONFIRMED_HASH, REGISTERED + 1]])
  findHeights = async (hashes: Set<string>): Promise<Map<string, number>> =>
    new Map([...this.confirmed]
      .map(([hash, height]) => [Buffer.from(displayHexToWire(hash)).toString('hex'), height] as const)
      .filter(([wire]) => hashes.has(wire)))
  getRegistrations = async (): Promise<Map<string, ProviderRegistration>> => new Map(this.registrations)
  writeRegistrations = async (put: Map<string, ProviderRegistration>, del: string[] = []): Promise<void> => {
    put.forEach((registration, proTxHash) => this.registrations.set(proTxHash, registration))
    for (const proTxHash of del) this.registrations.delete(proTxHash)
  }
}

const peer = {host: 'peer', port: 19999, sent: [] as unknown[], sendMessage(msg: unknown) { this.sent.push(msg) }}
const pool = {
  readyPeers: new Set([peer]),
  messages: {GetData: (items: unknown) => ({command: 'getdata', items})},
}

const entry = (proRegTxHash: string, confirmedHash: string): SimplifiedMNListEntry => ({
  nVersion: 2, proRegTxHash, confirmedHash, service: new Uint8Array(18),
  address: {networkId: 1, addr: new Uint8Array(4), host: '52.89.154.48', port: 19999},
  pubKeyOperator: '81'.repeat(48), keyIDVoting: '00'.repeat(20), isValid: true, nType: MnType.Evo,
  platformHTTPPort: 1443, platformNodeID: '6d'.repeat(20),
})

// The block confirmedHash points below: one transaction, so the merkle root is its txid.
const registrationBlock = () => {
  const tx = Transaction.fromHex(EVO_TX)
  return {hash: () => hashHeaderRaw(headerAt(REGISTERED)), txs: [tx], blockHeader: {merkleRoot: tx.hash()}}
}

describe('provider registry', () => {
  let store: FakeStore
  let lists: NetworkMasternode[][]
  let registry: ProviderRegistry

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    store = new FakeStore()
    lists = []
    peer.sent = []
    registry = new ProviderRegistry({
      pool: () => pool as unknown as PoolService,
      chain: () => store as unknown as ChainStore,
      events: {masternodeList: (_network, masternodes) => lists.push(masternodes), evonodeDapiUrls: () => undefined, platformQuorums: () => undefined, listedMasternodes: () => undefined},
    })
  })
  afterEach(() => {
    registry.resetPool()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reads a new node\'s ProRegTx from the block below its confirmedHash, then lists it', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    expect(lists).toEqual([])
    expect(peer.sent).toHaveLength(1)

    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))

    expect(lists[0][0]).toMatchObject({proTxHash: EVO, ownerAddress: 'yLMWYiFxCpPwim9YuosKAozkqsGf283XCa', registeredHeight: REGISTERED})
    expect(store.registrations.get(EVO)?.collateralVout).toBe(32)
  })

  it('lists at once, with no block asked, a node already indexed', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))

    const restarted = new ProviderRegistry({
      pool: () => pool as unknown as PoolService,
      chain: () => store as unknown as ChainStore,
      events: {masternodeList: (_network, masternodes) => lists.push(masternodes), evonodeDapiUrls: () => undefined, platformQuorums: () => undefined, listedMasternodes: () => undefined},
    })
    peer.sent = []
    await restarted.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])

    expect(peer.sent).toEqual([])
    expect(lists[1][0].ownerAddress).toBe('yLMWYiFxCpPwim9YuosKAozkqsGf283XCa')
  })

  it('publishes a cached shared node while peers have not answered for an unrelated new node', async () => {
    const shared = 'cd'.repeat(32)
    store.registrations.set(shared, {
      height: REGISTERED - 100, isEvo: false, collateralTxid: shared, collateralVout: 3,
      collateralAddress: null, ownerAddress: null, platformP2PPort: null,
      payouts: [{height: REGISTERED - 100, address: 'yreward1, yreward2'}],
      shares: [{ownerAddress: 'yfirst', amountDuffs: 45000000000}, {ownerAddress: 'ysecond', amountDuffs: 55000000000}],
    })
    await registry.offer(store as never, REGISTERED, [entry(shared, '11'.repeat(32)), entry(EVO, '00'.repeat(32))])
    expect(lists[0]?.[0]).toMatchObject({proTxHash: shared, isShared: true, payeeAddress: 'yreward1, yreward2', shares: [
      {ownerAddress: 'yfirst', amountDuffs: 45000000000n}, {ownerAddress: 'ysecond', amountDuffs: 55000000000n},
    ]})
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists.at(-1)?.[1].registeredHeight).toBe(REGISTERED))
  })

  it('waits for the confirmed registration alone when a list also contains unconfirmed nodes', async () => {
    store.network = 'mainnet'
    store.confirmed.set(CONFIRMED_HASH, REGISTERED + 15)
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH), entry('cd'.repeat(32), '00'.repeat(32))])
    expect(lists).toEqual([])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists.at(-1)?.[0].registeredHeight).toBe(REGISTERED))
  })

  it('promotes an outstanding candidate block when a later list confirms the node', async () => {
    await registry.offer(store as never, REGISTERED, [entry(EVO, '00'.repeat(32))])
    lists.length = 0
    await registry.offer(store as never, REGISTERED + 1, [entry(EVO, CONFIRMED_HASH)])
    expect(lists).toEqual([])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists.at(-1)?.[0].registeredHeight).toBe(REGISTERED))
  })

  // Core adds a node in its registration block with an empty confirmedHash.
  it('reads a new unconfirmed node from the block that added it, without waiting for confirmedHash', async () => {
    await registry.offer(store as never, REGISTERED - 1, [])
    await registry.offer(store as never, REGISTERED, [entry(EVO, '00'.repeat(32))])
    expect(peer.sent).toHaveLength(1)

    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists.at(-1)?.[0]).toMatchObject({
      proTxHash: EVO, ownerAddress: 'yLMWYiFxCpPwim9YuosKAozkqsGf283XCa', registeredHeight: REGISTERED,
    }))
  })

  it('finds an unconfirmed registration in a block skipped between two proven lists', async () => {
    await registry.offer(store as never, REGISTERED - 1, [])
    await registry.offer(store as never, REGISTERED + 1, [entry(EVO, '00'.repeat(32))])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    expect(store.registrations.get(EVO)?.height).toBe(REGISTERED)
  })

  it('reads a new unconfirmed node from the first full list on a recent block', async () => {
    await registry.offer(store as never, REGISTERED, [entry(EVO, '00'.repeat(32))])
    expect(peer.sent).toHaveLength(2)

    const dummy = new Transaction()
    dummy.addInput(new Input('01'.repeat(32), 0, new Script(), 0xffffffff))
    dummy.addOutput(new Output(1000n, Script.fromHex(`76a914${'11'.repeat(20)}88ac`)))
    registry.onBlock(peer as never, {
      block: {hash: () => hashHeaderRaw(headerAt(REGISTERED - 1)), txs: [dummy], blockHeader: {merkleRoot: dummy.hash()}},
    } as never)
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists.at(-1)?.[0]).toMatchObject({
      proTxHash: EVO, ownerAddress: 'yLMWYiFxCpPwim9YuosKAozkqsGf283XCa', registeredHeight: REGISTERED,
    }))
  })

  // A list arriving mid-index waits for it, and a node already queued is not asked again.
  it('indexes two lists that arrive together in turn, and asks each block once', async () => {
    // More registration blocks than are fetched at once, so some wait in the queue.
    const others = Array.from({length: 8}, (_, i) => {
      const confirmedHash = (i + 16).toString(16).repeat(32)
      store.confirmed.set(confirmedHash, REGISTERED + 10 * (i + 1))
      return entry((i + 16).toString(16).repeat(32).replace(/^../, 'ee'), confirmedHash)
    })
    const list = [entry(EVO, CONFIRMED_HASH), ...others]
    await Promise.all([registry.offer(store as never, TIP, list), registry.offer(store as never, TIP + 1, list)])
    expect(peer.sent).toHaveLength(8)

    const warn = vi.mocked(console.warn)
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(store.registrations.has(EVO)).toBe(true))
    await vi.waitFor(() => expect(peer.sent).toHaveLength(9))
    expect(warn.mock.calls.flat().join(' ')).not.toContain('index write failed')
  })

  it('ignores a block it never asked for', async () => {
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await Promise.resolve()
    expect(store.registrations.size).toBe(0)
  })

  // A peer that answers with a block whose transactions are not under its root.
  it('does not read a block that fails its merkle root', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    const forged = {...registrationBlock(), blockHeader: {merkleRoot: 'ff'.repeat(32)}}

    registry.onBlock(peer as never, {block: forged} as never)
    await Promise.resolve()
    expect(store.registrations.size).toBe(0)
    expect(lists).toEqual([])
  })

  it('drops a node that left the list', async () => {
    store.registrations.set('cd'.repeat(32), {...{} as ProviderRegistration, height: 1, payouts: [{height: 1, address: null}], shares: []})
    await registry.offer(store as never, TIP, [])

    expect(store.registrations.size).toBe(0)
    expect(lists).toEqual([[]])
  })

  it('keeps payout changes in height order, ignoring one replayed by a rescan', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))

    await registry.applyPayouts([{proTxHash: EVO, payoutAddress: 'yFirst', height: REGISTERED + 5}])
    await registry.applyPayouts([{proTxHash: EVO, payoutAddress: 'ySecond', height: REGISTERED + 10}])
    await registry.applyPayouts([{proTxHash: EVO, payoutAddress: 'yFirst', height: REGISTERED + 5}])

    expect(store.registrations.get(EVO)!.payouts.map(({address}) => address))
      .toEqual(['yeRZBWYfeNE4yVUHV4ZLs83Ppn9aMRH57A', 'yFirst', 'ySecond'])
    expect(lists.at(-1)![0].payeeAddress).toBe('ySecond')
  })

  // The registration outlives a reorg that only crosses its payout changes.
  it('drops only the payout changes above a rewind, and takes the rescan\'s again', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))
    await registry.applyPayouts([
      {proTxHash: EVO, payoutAddress: 'yKept', height: REGISTERED + 5},
      {proTxHash: EVO, payoutAddress: 'yOrphaned', height: REGISTERED + 10},
    ])

    await registry.rewound(REGISTERED + 9)
    expect(store.registrations.get(EVO)!.payouts.at(-1)!.address).toBe('yKept')

    await registry.applyPayouts([{proTxHash: EVO, payoutAddress: 'yRemined', height: REGISTERED + 11}])
    expect(store.registrations.get(EVO)!.payouts.at(-1)!.address).toBe('yRemined')
  })

  it('reads again a registration from before the share table was kept', async () => {
    store.registrations.set(EVO, {...{} as ProviderRegistration, height: REGISTERED, payouts: [{height: REGISTERED, address: null}]})
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))
    expect(store.registrations.get(EVO)!.shares).toEqual([])
  })

  it('reads again a shared registration from before shared payouts were kept', async () => {
    store.registrations.set(EVO, {
      ...{} as ProviderRegistration, height: REGISTERED, payouts: [{height: REGISTERED, address: null}],
      shares: [{ownerAddress: 'yfirst', amountDuffs: 50000000000}],
    })
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    expect(peer.sent).toHaveLength(1)
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))
    expect(store.registrations.get(EVO)!.shares).toEqual([])
  })

  it('reads again a registration whose own block was rewound', async () => {
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    registry.onBlock(peer as never, {block: registrationBlock()} as never)
    await vi.waitFor(() => expect(lists).toHaveLength(1))

    await registry.rewound(REGISTERED - 1)
    expect(store.registrations.has(EVO)).toBe(false)
  })

  // An all-zero confirmedHash can never be found, so the walk could not stop early.
  it('does not look up the height of a node that is not confirmed yet', async () => {
    const asked = vi.spyOn(store, 'findHeights')
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH), entry('cd'.repeat(32), '00'.repeat(32))])

    expect([...asked.mock.calls[0][0]]).toEqual([Buffer.from(displayHexToWire(CONFIRMED_HASH)).toString('hex')])
  })

  it('reads again an entry stored without a payout history', async () => {
    store.registrations.set(EVO, {height: REGISTERED} as ProviderRegistration)
    await registry.offer(store as never, TIP, [entry(EVO, CONFIRMED_HASH)])
    expect(peer.sent).toHaveLength(1)
  })
})
