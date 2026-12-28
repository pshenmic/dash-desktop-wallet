import {describe, expect, it, vi} from 'vitest'
import type {IpcMainInvokeEvent} from 'electron/utility'
import {AddContactHandler} from '../../src/main/src/api/contacts/addContact'
import {EstimateFeeHandler} from '../../src/main/src/api/wallet/estimateFee'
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
    const handler = new EstimateFeeHandler({estimateFee} as never)

    await expect(handler.handle(EVENT, 'w1', 'bogus' as never, {amountCredits: 0n, recipient: ''}))
      .rejects.toThrow('Unknown fee operation')
    expect(estimateFee).not.toHaveBeenCalled()
  })

  it('rejects a non-positive funding amount and an unknown funding kind', async () => {
    const handler = new StartAssetLockFundingHandler({} as never, {} as never, {} as never)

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
})
