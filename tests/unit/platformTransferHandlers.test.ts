import {describe, expect, it, vi} from 'vitest'
import type {IpcMainInvokeEvent} from 'electron/utility'
import {CreateIdentityFromAddressesHandler} from '../../src/main/src/api/wallet/createIdentityFromAddresses'
import {SendPlatformTransferHandler} from '../../src/main/src/api/wallet/sendPlatformTransfer'
import {WithdrawIdentityCreditsHandler} from '../../src/main/src/api/wallet/withdrawIdentityCredits'

const EVENT = {} as IpcMainInvokeEvent

describe('platform transfer handlers', () => {
  it('prepares a platform transfer, submits it with the unlocked seed and returns the result', async () => {
    const prepared = {
      network: 'testnet',
      request: {inputs: [], feeStrategy: [], recipients: [{address: 'to', amountCredits: 500_000n}]},
      amountCredits: 500_000n,
      feeCredits: 1n,
      fromAddress: 'from',
      toAddress: 'to',
    }
    const service = {preparePlatformTransfer: vi.fn().mockResolvedValue(prepared)}
    const wallet = {walletId: 'w1', network: 'testnet'}
    const walletService = {
      withUnlockedWallet: vi.fn((_walletId, _password, work) => work({wallet, seed: new Uint8Array([1])})),
    }
    const platform = {request: vi.fn().mockResolvedValue({stHash: 'st'})}
    const candidates = [{platformAddress: 'from'}]
    const plan = {inputs: [], feeCredits: 1n}
    const planInputs = vi.fn().mockResolvedValue({plan})
    const handler = new SendPlatformTransferHandler(
      service as never, walletService as never, platform as never,
      {planInputs} as never, {loadCandidates: async () => candidates} as never,
    )

    await expect(handler.handle(EVENT, 'w1', null, prepared.request.recipients, 'password')).resolves.toEqual({
      stHash: 'st',
      amountCredits: 500_000n,
      feeCredits: 1n,
      fromAddress: 'from',
      toAddress: 'to',
    })
    expect(planInputs).toHaveBeenCalledWith(wallet, 'addressFundsTransfer', {
      amountCredits: 500_000n, recipient: ['to'], platformSource: null,
    }, candidates)
    expect(service.preparePlatformTransfer).toHaveBeenCalledWith(wallet, prepared.request.recipients, plan)
    expect(platform.request).toHaveBeenCalledWith('addressTransfer', 'testnet', {
      seed: expect.any(Uint8Array),
      ...prepared.request,
    })
  })

  it('records a created identity after its transition is broadcast', async () => {
    const prepared = {
      network: 'testnet',
      identityIndex: 2,
      request: {identityIndex: 2, inputs: [], feeStrategy: []},
      amountCredits: 200_000n,
      feeCredits: 1n,
      fromAddress: 'from',
    }
    const service = {
      prepareIdentityCreate: vi.fn().mockResolvedValue(prepared),
      recordCreatedIdentity: vi.fn().mockResolvedValue(undefined),
    }
    const walletService = {
      withUnlockedWallet: vi.fn((_walletId, _password, work) => work({
        wallet: {walletId: 'w1', network: 'testnet'}, seed: new Uint8Array([1]),
      })),
    }
    const platform = {request: vi.fn().mockResolvedValue({stHash: 'st', identifier: 'id'})}
    const handler = new CreateIdentityFromAddressesHandler(
      service as never, walletService as never, platform as never,
      {planInputs: async () => ({plan: {inputs: []}})} as never, {loadCandidates: async () => []} as never,
    )

    await expect(handler.handle(EVENT, 'w1', null, 200_000n, 'password')).resolves.toEqual({
      identifier: 'id',
      identityIndex: 2,
      stHash: 'st',
      amountCredits: 200_000n,
      feeCredits: 1n,
      fromAddress: 'from',
    })
    expect(service.recordCreatedIdentity).toHaveBeenCalledWith('w1', 'testnet', 2, 'id')
    expect(platform.request.mock.invocationCallOrder[0]).toBeLessThan(service.recordCreatedIdentity.mock.invocationCallOrder[0])
  })

  it('zeroes a resolved private key when the withdrawal request fails', async () => {
    const privateKey = new Uint8Array([1, 2, 3])
    const service = {
      prepareIdentityWithdrawal: vi.fn().mockResolvedValue({
        network: 'testnet',
        source: {kind: 'masternode', publicKey: new Uint8Array([4])},
        request: {identifier: 'id', amountCredits: 5n, coreAddress: 'yaddr', coreFeePerByte: 2},
        amountCredits: 5n,
        feeCredits: 1n,
        fromAddress: 'id',
        toAddress: 'yaddr',
      }),
    }
    const walletService = {
      getWalletById: async () => ({walletId: 'w1', network: 'testnet'}),
      withUnlockedWallet: vi.fn((_walletId, _password, work) => work({seed: new Uint8Array([1])})),
    }
    const platform = {request: vi.fn().mockRejectedValue(new Error('broadcast failed'))}
    const handler = new WithdrawIdentityCreditsHandler(
      service as never, walletService as never, platform as never,
      {requireFee: async () => 1n} as never, {identityKeyFor: async () => privateKey} as never,
    )

    await expect(handler.handle(EVENT, 'w1', 'id', 'yaddr', 5n, 'password')).rejects.toThrow('broadcast failed')
    expect([...privateKey]).toEqual([0, 0, 0])
  })
})
