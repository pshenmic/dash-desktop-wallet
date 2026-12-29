import {expect, it, vi} from 'vitest'
import {AddWalletAddressHandler} from '../../src/main/src/api/wallet/addWalletAddress'
import {ShieldToPoolHandler} from '../../src/main/src/api/wallet/shieldToPool'
import {PlatformTransferService} from '../../src/main/src/services/platform/PlatformTransferService'
import type {UnlockedWallet} from '../../src/main/src/types/UnlockedWallet'
import {shieldedAddressDeriver} from '../../src/main/src/utils/shieldedAddress'

it('watches the persisted address forward only and returns its string', async () => {
  const row = {address: 'new', index: 4, isChange: true}
  const addAddress = vi.fn().mockResolvedValue(row)
  const addWatchAddresses = vi.fn()
  const handler = new AddWalletAddressHandler({addAddress} as never, {addWatchAddresses} as never)
  expect(await handler.handle(null as never, 'wallet', true)).toBe('new')
  expect(addAddress).toHaveBeenCalledWith('wallet', true)
  expect(addWatchAddresses).toHaveBeenCalledWith('wallet', [row], {forwardOnly: true})
})

it('records the shield before returning and wipes the refresh seed when discovery finishes', async () => {
  const seed = new Uint8Array(64).fill(1)
  const recipient = shieldedAddressDeriver(seed, 'testnet').derive(0).address
  const wallets = {
    async withUnlockedWallet<T>(_id: string, _password: string, work: (context: UnlockedWallet) => Promise<T>) {
      try {
        return await work({wallet: {network: 'testnet'} as never, seed})
      } finally {
        seed.fill(0)
      }
    },
  }
  const plan = {
    maxShieldableCredits: 90n, feeReserveCredits: 10n,
    usable: [{platformAddress: 'from', index: 2, nonce: 3, balanceCredits: 100n}],
  }
  const transfers = new PlatformTransferService(
    null as never, null as never, null as never, null as never, null as never,
  )
  const request = vi.fn().mockResolvedValue({stHash: 'hash'})
  const record = {hash: 'hash', type: 'SHIELD', sides: [], paid: null}
  const buildShieldRecord = vi.fn().mockResolvedValue(record)
  const recordShieldedSend = vi.fn().mockResolvedValue(undefined)
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const refreshNotes = vi.fn().mockReturnValue(pending)
  const handler = new ShieldToPoolHandler(
    wallets as never, transfers, {request} as never, {buildShieldRecord, refreshNotes} as never, {recordShieldedSend} as never,
    {shieldPlan: async () => ({plan})} as never, {loadCandidates: async () => plan.usable} as never,
  )
  expect(await handler.handle(null as never, 'wallet', null, recipient, 90n, 'password'))
    .toEqual({stHash: 'hash', fromAddress: 'from', amountCredits: 90n})
  expect(request).toHaveBeenCalledWith('shield', 'testnet', {
    seed, recipient, amountCredits: 90n, inputs: [{platformAddress: 'from', index: 2, nonce: 3, credits: 90n}],
  })
  expect(buildShieldRecord).toHaveBeenCalledWith('wallet', 'hash', {from: 'from', to: recipient, credits: 90n})
  expect(recordShieldedSend).toHaveBeenCalledWith('wallet', record)
  expect(recordShieldedSend.mock.invocationCallOrder[0]).toBeLessThan(refreshNotes.mock.invocationCallOrder[0])
  const refreshSeed = refreshNotes.mock.calls[0][2]
  expect(seed).toEqual(new Uint8Array(64))
  expect(refreshSeed).toEqual(new Uint8Array(64).fill(1))
  finish()
  await pending
  expect(refreshSeed).toEqual(new Uint8Array(64))
})
