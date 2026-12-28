import {describe, it, expect, beforeEach, vi} from 'vitest'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {IdentityDAO} from '../../src/main/src/database/IdentityDAO'
import {AssetLockService} from '../../src/main/src/services/platform/AssetLockService'
import {PlatformWorkerService} from '../../src/main/src/services/platform/PlatformWorkerService'
import {IdentityRegistrationService} from '../../src/main/src/services/platform/IdentityRegistrationService'
import {FeeService} from '../../src/main/src/services/wallet/FeeService'
import {AssetLockFundingProcess} from '../../src/main/src/processes/AssetLockFundingProcess'
import {withUnlockedWallet} from '../../src/main/src/utils/walletSeed'
import {Wallet} from '../../src/main/src/types/Wallet'
import {encryptMnemonic} from '../../src/main/src/utils'
import {AcquireParams, AssetLockFundingRow} from '../../src/main/src/types/AssetLock'
import {AssetLockFundingStatus} from '../../src/main/src/enums/AssetLockFundingStatus'
import {StartAssetLockFundingHandler} from '../../src/main/src/api/wallet/startAssetLockFunding'

const WALLET_ID = 'wallet-1'
const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const PASSWORD = 'password123'
// The lock carries only what the user asked for; the transition takes its fee
// out of the credits the lock makes.
const AMOUNT = 200_000n
const L2_FEE_CREDITS = 50_000_000n
const LOCKED_AMOUNT = AMOUNT
const REGISTRATION_PATH = "m/9'/1'/5'/1'/0"
const TOP_UP_PATH = "m/9'/1'/5'/2'/0"
const TARGET_IDENTITY = '4EfA9Jrvv3nnCFdSf7fad59851iiTRZ6Wcu6YVJ4iSeF'
const PROOF = {type: 'instantLock', instantLock: 'aa', transaction: 'bb'} as const

const row = (overrides: Partial<AssetLockFundingRow> = {}): AssetLockFundingRow => ({
  id: 1,
  walletId: WALLET_ID,
  txid: 'assetlock-txid',
  outputIndex: 0,
  creditDerivationPath: REGISTRATION_PATH,
  amountDuffs: LOCKED_AMOUNT,
  toPlatformAddress: '',
  kind: 'identity',
  status: AssetLockFundingStatus.L1Broadcast,
  stHash: null,
  error: null,
  identityIndex: 0,
  txHex: null,
  assetLockProof: null,
  createdAt: 0,
  ...overrides,
})

describe('identity funding from an asset lock', () => {
  let funding: AssetLockFundingProcess
  let assetLock: AssetLockService
  let request: ReturnType<typeof vi.fn>
  let insertIdentity: ReturnType<typeof vi.fn>
  let acquire: ReturnType<typeof vi.fn>
  let buildAssetLock: ReturnType<typeof vi.fn>
  let reacquire: ReturnType<typeof vi.fn>
  let done: ReturnType<typeof vi.fn>
  const create = (amountDuffs = AMOUNT, password = PASSWORD) =>
    funding.start(WALLET_ID, password, {kind: 'identity', destination: '', amountDuffs})

  const wallet: Wallet = {
    walletId: WALLET_ID,
    network: 'testnet',
    label: null,
    encryptedMnemonic: encryptMnemonic(MNEMONIC, PASSWORD, 1_000),
    selected: true,
    platformXpub: null,
    coreXpub: null,
    dashPayXpub: null,
  }

  const settled = (mock: ReturnType<typeof vi.fn>): Promise<void> =>
    vi.waitFor(() => {
      if (mock.mock.calls.length === 0) throw new Error('not settled yet')
    })

  beforeEach(() => {
    let active: AssetLockFundingRow | null = null
    buildAssetLock = vi.fn().mockResolvedValue({txid: 'assetlock-txid', tx: {hex: () => '00'}})
    acquire = vi.fn(async (params: Omit<AcquireParams, 'seed'>) => {
      active = row({kind: params.kind, toPlatformAddress: params.destination, creditDerivationPath: params.credit!.derivationPath})
    })
    reacquire = vi.fn(async (stored: AssetLockFundingRow) => ({row: stored, proof: PROOF}))
    done = vi.fn().mockResolvedValue(undefined)
    const wallets = {getWalletById: vi.fn().mockResolvedValue(wallet)} as unknown as WalletDAO
    assetLock = new AssetLockService(wallets, {updateStatus: vi.fn()} as never, null as never, null as never)
    assetLock.getResumable = vi.fn(async () => active)
    assetLock.recordFunding = acquire as never
    assetLock.awaitProof = vi.fn().mockResolvedValue(PROOF)
    assetLock.reacquire = reacquire as never
    assetLock.done = done as never

    insertIdentity = vi.fn().mockResolvedValue(undefined)
    const identityDAO = {
      getIdentitiesByWalletId: vi.fn().mockResolvedValue([]),
      getByIdentifier: vi.fn().mockResolvedValue(null),
      insertIdentity,
    } as unknown as IdentityDAO

    request = vi.fn().mockImplementation(async (kind: string) =>
      kind === 'identityScan'
        ? {identities: [], nextFreeIndex: 0}
        : {stHash: 'sthash', identifier: 'identifierABC'})

    const identities = new IdentityRegistrationService(
      identityDAO,
      {request} as unknown as PlatformWorkerService,
    )
    funding = new AssetLockFundingProcess(
      {withUnlockedWallet: withUnlockedWallet.bind(null, wallets)} as never,
      assetLock, null as never, identities, null as never, null as never,
      {lockTransitionFee: vi.fn().mockResolvedValue(L2_FEE_CREDITS)} as unknown as FeeService,
      null as never, {buildAssetLock} as never, {broadcastTransaction: async () => ({})} as never,
      {forWallet: () => ({getUsedAddresses: async () => []})} as never,
    )
  })

  it('funds the lock with the registration key and settles the identity create', async () => {
    await create()
    await settled(done)

    expect(acquire).toHaveBeenCalledWith(expect.objectContaining({
      walletId: WALLET_ID,
      kind: 'identity',
      amountDuffs: LOCKED_AMOUNT,
      identityIndex: 0,
      credit: expect.objectContaining({derivationPath: REGISTRATION_PATH}),
    }), expect.objectContaining({txid: 'assetlock-txid'}))
    expect(acquire.mock.calls[0][0]).not.toHaveProperty('password')
    expect(acquire.mock.calls[0][0]).not.toHaveProperty('seed')
    expect(request).toHaveBeenCalledWith('identityCreateFromAssetLock', 'testnet', expect.objectContaining({
      txid: 'assetlock-txid',
      assetLockProof: PROOF,
      creditDerivationPath: REGISTRATION_PATH,
      identityIndex: 0,
    }))
    expect(insertIdentity).toHaveBeenCalledWith(
      expect.objectContaining({walletId: WALLET_ID, identityIndex: 0, identifier: 'identifierABC'}),
      'assetlock-txid',
    )
    await expect(funding.getState(WALLET_ID)).resolves.toMatchObject({phase: 'done', identityIdentifier: 'identifierABC'})
    expect(done).toHaveBeenCalledWith(expect.objectContaining({walletId: WALLET_ID, txid: 'assetlock-txid'}), 'sthash')
  })

  // The seed is live for as long as the lock takes to confirm, so nothing may
  // still be able to read it once the job is over.
  it('zeroes the seed once the funding settles', async () => {
    await create()
    const seed = buildAssetLock.mock.calls[0][2] as Uint8Array
    expect(seed.some(byte => byte !== 0)).toBe(true)

    await vi.waitFor(() => {
      if (seed.some(byte => byte !== 0)) throw new Error('seed not zeroed yet')
    })
  })

  it('zeroes the seed when the funding fails', async () => {
    request.mockImplementation(async (kind: string) => {
      if (kind === 'identityScan') return {identities: [], nextFreeIndex: 0}
      throw new Error('network down')
    })

    await create()
    const seed = buildAssetLock.mock.calls[0][2] as Uint8Array

    await vi.waitFor(() => {
      if (seed.some(byte => byte !== 0)) throw new Error('seed not zeroed yet')
    })
  })

  it('refuses an amount the fee would consume before anything locks', async () => {
    await expect(
      create(L2_FEE_CREDITS / 1_000n),
    ).rejects.toThrow(/must exceed/)

    expect(acquire).not.toHaveBeenCalled()
  })

  it('throws a user-facing error for an invalid password', async () => {
    await expect(
      create(AMOUNT, 'wrong-password'),
    ).rejects.toThrow('Invalid wallet password')

    expect(acquire).not.toHaveBeenCalled()
  })

  it('hands a failed settlement to the funding state', async () => {
    // The index scan still has to succeed — it runs before the job exists, so
    // its failures throw to the caller rather than landing in the state.
    request.mockImplementation(async (kind: string) => {
      if (kind === 'identityScan') return {identities: [], nextFreeIndex: 0}
      throw new Error('network down')
    })

    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await create()
      await vi.waitFor(async () => {
        expect(await funding.getState(WALLET_ID)).toMatchObject({phase: 'resumable', error: 'network down'})
      })
      expect(errors.mock.calls.flat().join(' ')).toContain('assetlock-txid')
      expect(errors.mock.calls.flat().join(' ')).toContain('network down')
    } finally {
      errors.mockRestore()
    }
    expect(insertIdentity).not.toHaveBeenCalled()
    expect(done).not.toHaveBeenCalled()
  })

  it('tops up an identity with a dedicated top-up funding key', async () => {
    request.mockResolvedValue({stHash: 'topup-sthash'})

    await funding.start(WALLET_ID, PASSWORD, {kind: 'identityTopUp', destination: TARGET_IDENTITY, amountDuffs: AMOUNT})
    await settled(done)

    expect(acquire).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'identityTopUp',
      destination: TARGET_IDENTITY,
      credit: expect.objectContaining({derivationPath: TOP_UP_PATH}),
    }), expect.objectContaining({txid: 'assetlock-txid'}))
    expect(request).toHaveBeenCalledWith('identityTopUpFromAssetLock', 'testnet', expect.objectContaining({
      identifier: TARGET_IDENTITY,
      creditDerivationPath: TOP_UP_PATH,
    }))
    expect(insertIdentity).not.toHaveBeenCalled()
    await expect(funding.getState(WALLET_ID)).resolves.toMatchObject({phase: 'done', identityIdentifier: TARGET_IDENTITY})
    expect(done).toHaveBeenCalledWith(expect.objectContaining({walletId: WALLET_ID, txid: 'assetlock-txid'}), 'topup-sthash')
  })

  it('rejects a top-up without an identity identifier', async () => {
    const handler = new StartAssetLockFundingHandler(funding)
    await expect(
      handler.handle(null as never, WALLET_ID, '', AMOUNT, PASSWORD, 'identityTopUp'),
    ).rejects.toThrow('Identity identifier is required')

    expect(acquire).not.toHaveBeenCalled()
  })

  it('resumes a persisted funding by the kind recorded on the row', async () => {
    const stored = row({kind: 'identity', identityIndex: 0})

    assetLock.getResumable = vi.fn().mockResolvedValue(stored)
    await funding.resume(WALLET_ID, PASSWORD)
    await settled(done)

    expect(reacquire).toHaveBeenCalledWith(stored)
    expect(acquire).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledWith('identityCreateFromAssetLock', 'testnet', expect.objectContaining({identityIndex: 0}))
    expect(insertIdentity).toHaveBeenCalledOnce()
  })

  it('refuses to recover an identity without its original index', async () => {
    assetLock.getResumable = vi.fn().mockResolvedValue(row({identityIndex: null}))
    await expect(funding.resume(WALLET_ID, PASSWORD)).rejects.toThrow(/missing the identity index/)
    expect(reacquire).not.toHaveBeenCalled()
    expect(await funding.getState(WALLET_ID)).toMatchObject({phase: 'resumable'})
  })

  it('retries local identity persistence without resubmitting a confirmed transition', async () => {
    insertIdentity.mockRejectedValueOnce(new Error('database busy'))
    await create()
    await vi.waitFor(async () => {
      expect(await funding.getState(WALLET_ID)).toMatchObject({phase: 'resumable', stHash: 'sthash'})
    })
    assetLock.getResumable = vi.fn().mockResolvedValue(row({status: AssetLockFundingStatus.StBroadcast}))
    await funding.resume(WALLET_ID, PASSWORD)
    await settled(done)
    expect(request.mock.calls.filter(([kind]) => kind === 'identityCreateFromAssetLock')).toHaveLength(1)
    expect(insertIdentity).toHaveBeenCalledTimes(2)
    expect(reacquire).not.toHaveBeenCalled()
    expect(await funding.getState(WALLET_ID)).toMatchObject({phase: 'done', identityIdentifier: 'identifierABC'})
  })
})
