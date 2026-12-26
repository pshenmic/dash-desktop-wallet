import {describe, expect, it, vi} from 'vitest'

vi.mock('electron', () => ({utilityProcess: {fork: vi.fn()}}))
vi.mock('../../src/main/src/logTransport', () => ({logChildOutput: vi.fn()}))

import {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import {Preferences} from '../../src/main/src/preferences'

// A child that records what main posts to it; watchProviders reads nothing else.
function service(): {walletSync: WalletSyncService; posted: unknown[]} {
  const posted: unknown[] = []
  const walletSync = new WalletSyncService({} as never, {} as never, {} as never, Preferences.default())
  ;(walletSync as unknown as {child: unknown}).child = {postMessage: (command: unknown) => posted.push(command)}
  return {walletSync, posted}
}

describe('WalletSyncService.watchProviders', () => {
  // Discovery runs every two minutes and usually finds the same nodes.
  it('sends one command per watch set, whatever the order', async () => {
    const {walletSync, posted} = service()

    await walletSync.watchProviders('w1', ['a', 'b'])
    await walletSync.watchProviders('w1', ['b', 'a'])
    await walletSync.watchProviders('w1', ['a', 'b', 'a'])

    expect(posted).toHaveLength(1)
  })

  it('sends again when the set or the rewind height changes', async () => {
    const {walletSync, posted} = service()
    ;(walletSync as unknown as {transactionDAO: {getCursor: () => Promise<number | null>; resetCursor: () => Promise<void>}}).transactionDAO = {
      getCursor: async () => 100,
      resetCursor: async () => {},
    }

    await walletSync.watchProviders('w1', ['a'])
    await walletSync.watchProviders('w1', ['a', 'b'])
    await walletSync.watchProviders('w1', ['a', 'b'], 50)

    expect(posted).toHaveLength(3)
  })

  it('keeps wallets apart', async () => {
    const {walletSync, posted} = service()

    await walletSync.watchProviders('w1', ['a'])
    await walletSync.watchProviders('w2', ['a'])

    expect(posted).toHaveLength(2)
  })

  it('rewinds to the older of the registration and payout windows', async () => {
    const {walletSync, posted} = service()
    let resetTo: number | undefined
    ;(walletSync as unknown as {transactionDAO: {getCursor: () => Promise<number | null>; resetCursor: (walletId: string, height: number) => Promise<void>}}).transactionDAO = {
      getCursor: async () => 1000,
      resetCursor: async (_walletId: string, height: number) => { resetTo = height },
    }

    await walletSync.watchProviders('w1', ['a'], 100, ['ypayout'], 500)

    expect(posted).toEqual([{
      type: 'watchProviders', walletId: 'w1', proTxHashes: ['a'],
      payoutAddresses: ['ypayout'], rewindToHeight: 100,
    }])
    expect(resetTo).toBe(100)
  })

  it('resolves a history waiter when the list arrives or sync stops', async () => {
    const {walletSync} = service()
    const list = [{proTxHash: 'p'}] as never
    const handle = (event: unknown): void =>
      (walletSync as unknown as {handleP2PEvent: (e: unknown) => void}).handleP2PEvent(event)

    const pending = walletSync.waitForMasternodeList('testnet')
    handle({type: 'masternodeList', network: 'testnet', masternodes: list})
    await expect(pending).resolves.toEqual(list)

    const stopped = walletSync.waitForMasternodeList('mainnet')
    walletSync.stopSync()
    await expect(stopped).resolves.toBeNull()
  })
})
