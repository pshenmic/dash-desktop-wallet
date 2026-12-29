import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'

const stub = vi.hoisted(() => ({
  decryptMnemonic: vi.fn(() => 'mnemonic'),
  deriveShieldedAddress: vi.fn(),
  derivePlatformAddress: vi.fn(),
}))

// The seed every assertion follows: unlockWallet hands this exact array out, so
// a zeroed byte here is the wallet's own seed being overwritten.
const seed = new Uint8Array(64).fill(7)

vi.mock('../../src/main/src/utils', () => ({decryptMnemonic: stub.decryptMnemonic}))

vi.mock('dash-platform-sdk/src/keyPair/index.js', () => ({
  KeyPairController: class {
    mnemonicToSeed = (): Uint8Array => seed
    deriveShieldedAddress = stub.deriveShieldedAddress
    derivePlatformAddressFromXpub = stub.derivePlatformAddress
  },
}))

vi.mock('dash-platform-shielded', () => ({OrchardAddressWASM: class {}, DashPlatformShielded: class {}}))

import {ShieldedService} from '../../src/main/src/services/platform/ShieldedService'
import {ShieldedSpendProcess} from '../../src/main/src/processes/ShieldedSpendProcess'
import {withUnlockedWallet} from '../../src/main/src/utils/walletSeed'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {ShieldedNoteDAO} from '../../src/main/src/database/ShieldedNoteDAO'
import {ShieldedPoolDAO} from '../../src/main/src/database/ShieldedPoolDAO'
import {ShieldedAddressDAO} from '../../src/main/src/database/ShieldedAddressDAO'
import {IdentityDAO} from '../../src/main/src/database/IdentityDAO'
import {PlatformWorkerService} from '../../src/main/src/services/platform/PlatformWorkerService'
import {Preferences} from '../../src/main/src/preferences'

const WALLET = 'wallet-1'
const PASSWORD = 'password'
const transfer = {kind: 'shieldedTransfer' as const, recipients: [{address: 'recipient', amountCredits: 100n}]}

const zeroed = (): boolean => seed.every(byte => byte === 0)

type Fns = Record<string, ReturnType<typeof vi.fn>>

function wire(): {service: ShieldedService; spend: ShieldedSpendProcess; request: ReturnType<typeof vi.fn>; noteDAO: Fns; poolDAO: Fns} {
  const request = vi.fn(async (kind: string) => {
    if (kind === 'notesCount') return {count: 0}
    if (kind === 'sync') return {notes: []}
    return {stHash: 'st', identityId: null}
  })

  const walletDAO = {
    getWalletById: vi.fn().mockResolvedValue({
      walletId: WALLET, network: 'testnet', encryptedMnemonic: 'enc', platformXpub: 'xpub',
    }),
    getShieldedAddressCount: vi.fn().mockResolvedValue(1),
    setShieldedAddressCount: vi.fn(),
    getShieldedDecodedCount: vi.fn().mockResolvedValue(0),
    setShieldedDecodedCount: vi.fn(),
  }

  const noteDAO: Fns = {
    getUsedAddresses: vi.fn().mockResolvedValue(new Set<string>()),
    getOwnedNotes: vi.fn().mockResolvedValue([]),
    markSpent: vi.fn(),
    upsertNotes: vi.fn(),
  }

  const addressDAO: Fns = {
    getAddresses: vi.fn().mockResolvedValue([]),
    insertAddresses: vi.fn(),
    markAddressesUsed: vi.fn(),
  }

  const poolDAO: Fns = {
    getAllEncryptedNotes: vi.fn().mockResolvedValue([]),
    getEncryptedNotes: vi.fn().mockResolvedValue([]),
    getEncryptedNotesFrom: vi.fn().mockResolvedValue([{index: 0, ciphertext: 'aa'}]),
    saveEncryptedNotes: vi.fn(),
    getCount: vi.fn().mockResolvedValue(0),
  }

  const service = new ShieldedService(
    walletDAO as unknown as WalletDAO,
    {getIdentitiesByWalletId: vi.fn().mockResolvedValue([])} as unknown as IdentityDAO,
    noteDAO as unknown as ShieldedNoteDAO,
    poolDAO as unknown as ShieldedPoolDAO,
    addressDAO as unknown as ShieldedAddressDAO,
    {request} as unknown as PlatformWorkerService,
    Preferences.default(),
  )

  const wallets = {withUnlockedWallet: withUnlockedWallet.bind(null, walletDAO as unknown as WalletDAO)}
  const spend = new ShieldedSpendProcess(
    wallets as never, service, {request} as unknown as PlatformWorkerService,
    {recordShieldedSend: async () => undefined} as never,
  )
  return {service, spend, request, noteDAO, poolDAO}
}

describe('the seed a shielded job holds', () => {
  beforeEach(() => {
    seed.fill(7)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    stub.deriveShieldedAddress.mockReturnValue({toBech32m: () => 'shielded-addr'})
    stub.derivePlatformAddress.mockReturnValue({toBech32m: () => 'platform-addr'})
  })

  afterEach(() => vi.restoreAllMocks())

  // The window walk derives a gap of addresses at ~5ms each, so this holds the
  // seed well past the method that unlocked it.
  it('is zeroed once a new address is derived', async () => {
    const {service} = wire()

    await service.addAddress(WALLET, PASSWORD)

    expect(zeroed()).toBe(true)
  })

  it('is zeroed when the reveal is refused', async () => {
    const {service, poolDAO} = wire()
    poolDAO.getCount.mockResolvedValue(9)

    await expect(service.addAddress(WALLET, PASSWORD)).rejects.toThrow(/Sync the shielded pool/)

    expect(zeroed()).toBe(true)
  })

  // Proving runs for minutes past the method that started it, which is why the
  // job zeroes rather than the caller.
  it('is zeroed when a spend settles', async () => {
    const {spend} = wire()

    await spend.start(WALLET, PASSWORD, transfer)
    await vi.waitFor(() => expect(zeroed()).toBe(true))
    expect(spend.getState(WALLET)).toMatchObject({phase: 'done', stHash: 'st'})
  })

  it('is zeroed when a spend fails', async () => {
    const {spend, request} = wire()
    request.mockResolvedValueOnce({count: 0}).mockRejectedValue(new Error('prover died'))

    await spend.start(WALLET, PASSWORD, transfer)
    await vi.waitFor(() => expect(zeroed()).toBe(true))
    expect(spend.getState(WALLET)).toMatchObject({phase: 'error', error: 'prover died'})
  })

  it('shares progress across spend kinds without launching another proof for the wallet', async () => {
    const {spend, request, noteDAO} = wire()
    const proof = Promise.withResolvers<{stHash: string; identityId: null}>()
    request.mockResolvedValueOnce({count: 0}).mockReturnValueOnce(proof.promise)
    expect(spend.getState(WALLET).phase).toBe('idle')
    const starting = spend.start(WALLET, PASSWORD, transfer)
    expect((await spend.start(WALLET, PASSWORD, transfer)).phase).toBe('syncing')
    const initial = await starting
    const callbacks = request.mock.calls.find(([kind]) => kind === 'spend')![3]
    callbacks.onProgress('proving')
    expect(initial.phase).toBe('syncing')
    expect((await spend.start(WALLET, PASSWORD, {kind: 'identityCreateFromShielded', denominationCredits: 1n})).phase)
      .toBe('proving')
    expect(spend.getState('other').phase).toBe('idle')
    callbacks.onProgress('awaitingResult')
    expect(spend.getState(WALLET).phase).toBe('broadcasting')
    callbacks.onNotesSpent([2])
    expect(noteDAO.markSpent).toHaveBeenCalledWith(WALLET, [2])
    expect(request.mock.calls.filter(([kind]) => kind === 'spend')).toHaveLength(1)
    expect(zeroed()).toBe(false)
    proof.resolve({stHash: 'confirmed', identityId: null})
    await vi.waitFor(() => expect(zeroed()).toBe(true))
    expect(spend.getState(WALLET)).toMatchObject({phase: 'done', stHash: 'confirmed'})
  })

  // Nothing has taken ownership of the seed on this path, so the entry method
  // still has to clean up after itself.
  it('is zeroed when a spend throws before the job starts', async () => {
    const {spend, poolDAO} = wire()
    poolDAO.getAllEncryptedNotes.mockRejectedValue(new Error('database is locked'))

    expect(await spend.start(WALLET, PASSWORD, transfer)).toMatchObject({phase: 'error', error: 'database is locked'})

    expect(zeroed()).toBe(true)
  })

  it('is zeroed when a sync settles', async () => {
    const {service} = wire()

    await service.startSync(WALLET, PASSWORD)
    await vi.waitFor(() => expect(zeroed()).toBe(true))
  })

  it('is zeroed when an identity create settles', async () => {
    const {spend, request, service} = wire()
    request.mockResolvedValueOnce({count: 0}).mockResolvedValueOnce({nextFreeIndex: 3})
      .mockResolvedValueOnce({stHash: 'created', identityId: 'identifier'})
    const persist = vi.spyOn(service, 'persistCreatedIdentity').mockResolvedValue(undefined)

    await spend.start(WALLET, PASSWORD, {kind: 'identityCreateFromShielded', denominationCredits: 100n})
    await vi.waitFor(() => expect(zeroed()).toBe(true))
    expect(persist).toHaveBeenCalledWith({walletId: WALLET, network: 'testnet', identityIndex: 3}, 'identifier')
  })

  // The refresh that follows a spend trial-decrypts with the same seed. Zeroing
  // before it runs hands the worker 64 zero bytes and decodes nothing, silently.
  it('is still live while the post-spend refresh trial-decrypts', async () => {
    const {spend, request} = wire()
    let liveDuringSync: boolean | null = null
    request.mockImplementation(async (kind: string) => {
      if (kind === 'notesCount') return {count: 0}
      if (kind === 'sync') { liveDuringSync = !zeroed(); return {notes: []} }
      return {stHash: 'st', identityId: null}
    })

    await spend.start(WALLET, PASSWORD, transfer)
    await vi.waitFor(() => expect(zeroed()).toBe(true))

    expect(liveDuringSync).toBe(true)
  })

  // Zeroing on handoff rather than on settlement would hand the prover 64 zero
  // bytes and derive the wrong keys from them.
  it('is still live while the prover holds it', async () => {
    const {spend, request} = wire()
    let liveDuringSpend: boolean | null = null
    request.mockImplementation(async (kind: string) => {
      if (kind === 'notesCount') return {count: 0}
      if (kind === 'spend') liveDuringSpend = !zeroed()
      return {stHash: 'st', identityId: null}
    })

    await spend.start(WALLET, PASSWORD, transfer)
    await vi.waitFor(() => expect(zeroed()).toBe(true))

    expect(liveDuringSpend).toBe(true)
  })
})
