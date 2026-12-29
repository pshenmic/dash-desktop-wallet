import {describe, expect, it, vi} from 'vitest'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {AssetLockDAO} from '../../src/main/src/database/AssetLockDAO'
import {AssetLockService} from '../../src/main/src/services/platform/AssetLockService'
import {PlatformWorkerService} from '../../src/main/src/services/platform/PlatformWorkerService'
import {AcquireParams, AssetLockFundingRow} from '../../src/main/src/types/AssetLock'
import {AssetLockFundingProcess} from '../../src/main/src/processes/AssetLockFundingProcess'
import {PlatformTransferService} from '../../src/main/src/services/platform/PlatformTransferService'
import {ShieldedService} from '../../src/main/src/services/platform/ShieldedService'
import {Preferences} from '../../src/main/src/preferences'
import {UnlockedWallet} from '../../src/main/src/types/UnlockedWallet'
import {AssetLockFundingStatus} from '../../src/main/src/enums/AssetLockFundingStatus'
import {ASSET_LOCK_DISMISSED_ERROR} from '../../src/main/src/constants/credits'

const FUNDING: AssetLockFundingRow = {
  id: 1,
  walletId: 'wallet-1',
  txid: 'assetlock-txid',
  outputIndex: 0,
  creditDerivationPath: "m/9'/1'/5'/1'/0",
  amountDuffs: 200_000n,
  toPlatformAddress: 'yTest',
  kind: 'address',
  status: AssetLockFundingStatus.L1Broadcast,
  stHash: null,
  error: null,
  identityIndex: null,
  txHex: null,
  assetLockProof: null,
  createdAt: 0,
}

const address = {kind: 'address', destination: 'yTest', amountDuffs: 200_000n} as const

function setup(row: AssetLockFundingRow | null) {
  let active = row
  const getActiveFunding = vi.fn(async () => active)
  const updateStatus = vi.fn(async (_wallet: string, _tx: string, status: AssetLockFundingStatus) => {
    if (status === AssetLockFundingStatus.Error || status === AssetLockFundingStatus.Done) active = null
  })
  const assetLockDAO = {getActiveFunding, updateStatus} as unknown as AssetLockDAO
  const locks = new AssetLockService(
    {} as WalletDAO,
    assetLockDAO,
    null as never,
    {} as PlatformWorkerService,
  )
  const proof = {type: 'chainLock', coreChainLockedHeight: 123} as const
  const acquire = vi.fn(async (params: Omit<AcquireParams, 'seed'>) => {
    active = {...FUNDING, kind: params.kind, amountDuffs: params.amountDuffs, toPlatformAddress: params.destination}
  })
  locks.recordFunding = acquire
  locks.awaitProof = vi.fn().mockResolvedValue(proof)
  locks.reacquire = vi.fn(async stored => ({row: stored, proof}))
  const request = vi.fn(async (kind: string) => kind === 'transitionFee' ? {feeCredits: 1500n} : {stHash: 'hash'})
  const platform = {request} as never
  const preferences = Preferences.default()
  const shielded = new ShieldedService(
    null as never, null as never, null as never, null as never, null as never, platform, preferences,
  )
  const refresh = vi.spyOn(shielded, 'refreshNotes').mockResolvedValue(undefined)
  const transfers = new PlatformTransferService(
    null as never, null as never, null as never, platform, preferences,
  )
  const seed = new Uint8Array(64).fill(1)
  const wallets = {
    async withUnlockedWallet(walletId: string, _password: string, work: (context: UnlockedWallet) => Promise<void>) {
      try {
        await work({wallet: {walletId, network: 'testnet'} as never, seed})
      } finally {
        seed.fill(0)
      }
    },
  }
  const service = new AssetLockFundingProcess(
    wallets as never, locks, transfers, null as never, shielded,
    {recordShieldedSend: vi.fn().mockResolvedValue(undefined)} as never,
    {lockTransitionFee: async () => 1500n} as never,
    {loadCandidates: async () => [{platformAddress: 'remainder', index: 1}]} as never,
    {buildAssetLock: async () => ({txid: FUNDING.txid, tx: {hex: () => '00'}})} as never,
    {broadcastTransaction: async () => ({})} as never, null as never,
  )
  return {service, acquire, updateStatus, request, refresh, seed}
}

describe('asset lock funding process', () => {
  it('refuses a second start before the first transaction is recorded', async () => {
    const {service} = setup(null)
    const first = service.start('wallet-1', 'password', address)
    await expect(service.start('wallet-1', 'password', address)).rejects.toThrow(/in progress/)
    await first
  })

  it('does not publish done before the funding is saved', async () => {
    const {service, updateStatus, acquire, request} = setup(FUNDING)
    const saved = Promise.withResolvers<void>()
    updateStatus.mockResolvedValueOnce(undefined).mockReturnValueOnce(saved.promise)
    expect(await service.getState(FUNDING.walletId)).toMatchObject({phase: 'resumable', txid: FUNDING.txid})
    await service.resume(FUNDING.walletId, 'password')
    await vi.waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(2))
    expect(await service.getState(FUNDING.walletId)).toMatchObject({phase: 'broadcastingST', chainLockedHeight: 123})
    expect(await service.resume(FUNDING.walletId, 'password')).toMatchObject({phase: 'broadcastingST'})
    expect(acquire).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledWith('addressFundingFromAssetLock', 'testnet', expect.objectContaining({
      recipientCredits: 199_998_500n, remainderAddress: 'remainder', recipient: 'yTest',
    }))
    saved.resolve()
    await vi.waitFor(async () => expect(await service.getState(FUNDING.walletId)).toMatchObject({phase: 'done'}))
  })

  it('passes the chosen inputs and rounds up the address funding fee only once', async () => {
    const {service, acquire, request} = setup(null)
    const source = {kind: 'address', address: 'selected'} as const
    const initial = await service.start('wallet-1', 'password', {...address, source})
    expect(initial).toMatchObject({phase: 'building', amountDuffs: 200_002n})
    expect(acquire.mock.calls[0][0].source).toEqual(source)
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith('addressFundingFromAssetLock', 'testnet',
      expect.objectContaining({recipientCredits: 200_000_500n})))
  })

  it('holds the seed through shielded refresh and keeps a confirmed transfer successful on refresh failure', async () => {
    const {service, refresh, seed, request} = setup(null)
    const notes = Promise.withResolvers<void>()
    refresh.mockReturnValueOnce(notes.promise)
    await service.start('wallet-1', 'password', {...address, kind: 'shielded', destination: 'shielded'})
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith('wallet-1', 'testnet', seed))
    expect(request).toHaveBeenCalledWith('shieldFromAssetLock', 'testnet',
      expect.objectContaining({shieldAmountCredits: 200_000_500n, recipient: 'shielded'}))
    expect(seed[0]).toBe(1)
    notes.reject(new Error('offline'))
    await vi.waitFor(() => expect(seed[0]).toBe(0))
    expect(await service.getState('wallet-1')).toMatchObject({phase: 'done', stHash: 'hash', error: null})
  })

  it('allows dismissal of a completed funding while the separate note sync is running', async () => {
    const {service, refresh} = setup(null)
    const notes = Promise.withResolvers<void>()
    refresh.mockReturnValueOnce(notes.promise)
    await service.start('wallet-1', 'password', {...address, kind: 'shielded', destination: 'shielded'})
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    try {
      expect(await service.dismiss('wallet-1')).toMatchObject({phase: 'idle'})
    } finally {
      notes.resolve()
    }
  })

  it('keeps an unpersisted failure out of resume and releases the wallet for a new attempt', async () => {
    const {service, acquire} = setup(null)
    acquire.mockRejectedValueOnce(new Error('database busy'))
    await service.start('wallet-1', 'password', address)
    await vi.waitFor(async () => expect(await service.getState('wallet-1')).toMatchObject({phase: 'error', txid: null}))
    await expect(service.resume('wallet-1', 'password')).rejects.toThrow('No funding to resume')
    await expect(service.start('wallet-1', 'password', address)).resolves.toMatchObject({phase: 'building'})
  })

  it('marks persisted resumable funding as an error and returns to idle', async () => {
    const {service, updateStatus} = setup(FUNDING)

    await expect(service.dismiss(FUNDING.walletId)).resolves.toMatchObject({phase: 'idle'})
    expect(updateStatus).toHaveBeenCalledWith(
      FUNDING.walletId,
      FUNDING.txid,
      AssetLockFundingStatus.Error,
      {error: ASSET_LOCK_DISMISSED_ERROR},
    )
    await expect(service.getState(FUNDING.walletId)).resolves.toMatchObject({phase: 'idle'})
  })

  it('succeeds when there is no active persisted funding', async () => {
    const {service, updateStatus} = setup(null)

    await expect(service.dismiss('wallet-1')).resolves.toMatchObject({phase: 'idle'})
    expect(updateStatus).not.toHaveBeenCalled()
  })

  it('rejects dismissal of a running in-memory funding job', async () => {
    const {service, updateStatus} = setup(null)
    const starting = service.start('wallet-1', 'password', address)

    await expect(service.dismiss('wallet-1')).rejects.toThrow('Cannot dismiss funding while it is running')
    expect(updateStatus).not.toHaveBeenCalled()
    await starting
  })
})
