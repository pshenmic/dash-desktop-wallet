import {describe, expect, it, vi} from 'vitest'
import type {IpcMainInvokeEvent} from 'electron/utility'
import {AddContactHandler} from '../../src/main/src/api/contacts/addContact'
import {DeleteWalletHandler} from '../../src/main/src/api/wallet/deleteWallet'
import {EstimateFeeHandler} from '../../src/main/src/api/wallet/estimateFee'
import {RefreshDashPayHandler} from '../../src/main/src/api/wallet/refreshDashPay'
import {SignTransactionHandler} from '../../src/main/src/api/wallet/signTransaction'
import {StartAssetLockFundingHandler} from '../../src/main/src/api/wallet/startAssetLockFunding'

const EVENT = {} as IpcMainInvokeEvent

describe('controller validation', () => {
  it('validates and trims an added contact before calling the service', async () => {
    const addContact = vi.fn().mockResolvedValue(undefined)
    const handler = new AddContactHandler({addContact} as never)

    await expect(handler.handle(EVENT, '  ', 'yAddress', 'mainnet')).rejects.toThrow('Label is required')
    await expect(handler.handle(EVENT, 'Alice', '  ', 'mainnet')).rejects.toThrow('Address is required')
    await expect(handler.handle(EVENT, 'Alice', 'yAddress', 'regtest' as never)).rejects.toThrow('Invalid network')
    expect(addContact).not.toHaveBeenCalled()

    await handler.handle(EVENT, '  Alice  ', '  yAddress  ', 'mainnet')
    expect(addContact).toHaveBeenCalledWith('Alice', 'yAddress', 'mainnet')
  })

  it('rejects an unknown fee operation before pricing it', async () => {
    const estimateFee = vi.fn()
    const handler = new EstimateFeeHandler({estimateFee} as never, null as never, null as never, null as never)

    await expect(handler.handle(EVENT, 'w1', 'bogus' as never, {amountCredits: 0n, recipient: ''}))
      .rejects.toThrow('Unknown fee operation')
    expect(estimateFee).not.toHaveBeenCalled()
  })

  it('rejects a non-positive funding amount and an unknown funding kind', async () => {
    const handler = new StartAssetLockFundingHandler({} as never)

    await expect(handler.handle(EVENT, 'w1', 'tdash1qaddr', 0n, 'password'))
      .rejects.toThrow('Amount must be greater than zero')
    await expect(handler.handle(EVENT, 'w1', 'tdash1qaddr', 1n, 'password', 'bogus' as never))
      .rejects.toThrow('Unknown asset lock funding kind')
  })

  it('rejects signing with no selected inputs', async () => {
    const signTransaction = vi.fn()
    const handler = new SignTransactionHandler({signTransaction} as never)

    await expect(handler.handle(EVENT, 'w1', '00', [], 'password')).rejects.toThrow('No inputs selected to sign')
    expect(signTransaction).not.toHaveBeenCalled()
  })

  it('orchestrates DashPay refresh across identity and discovery services', async () => {
    const identityService = {refreshDashPay: vi.fn().mockResolvedValue(undefined)}
    const coreDiscoveryService = {rediscoverCoreAddresses: vi.fn().mockResolvedValue(undefined)}
    const handler = new RefreshDashPayHandler(identityService as never, coreDiscoveryService as never)

    await handler.handle(EVENT, 'w1')

    expect(identityService.refreshDashPay).toHaveBeenCalledWith('w1')
    expect(coreDiscoveryService.rediscoverCoreAddresses).toHaveBeenCalledWith('w1')
  })

  it('forgets wallet sync state and re-listens for the surviving selected wallet on delete', async () => {
    const walletService = {
      deleteWallet: vi.fn().mockResolvedValue(undefined),
      getSelectedWallet: vi.fn().mockResolvedValue({network: 'testnet', walletId: 'w2'}),
    }
    const walletSyncService = {
      forgetWallet: vi.fn().mockResolvedValue(undefined),
      startLockListen: vi.fn().mockResolvedValue(undefined),
    }
    const masternodes = {forgetWallet: vi.fn()}
    const handler = new DeleteWalletHandler(walletService as never, masternodes as never, walletSyncService as never)

    await handler.handle(EVENT, 'w1')

    expect(walletSyncService.forgetWallet).toHaveBeenCalledWith('w1')
    expect(walletService.deleteWallet).toHaveBeenCalledWith('w1')
    expect(masternodes.forgetWallet).toHaveBeenCalledWith('w1')
    expect(walletSyncService.startLockListen).toHaveBeenCalledWith('testnet', 'w2')
  })
})
