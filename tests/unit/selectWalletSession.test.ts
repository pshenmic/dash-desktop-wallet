import {describe, expect, it, vi} from 'vitest'
import {SelectWallet} from '../../src/main/src/api/wallet/selectWallet'

describe('selectWallet session startup', () => {
  it('starts the authenticated wallet session before running discovery separately', async () => {
    const order: string[] = []
    const walletService = {
      setSelectedWallet: vi.fn().mockImplementation(async () => {
        order.push('select')
      }),
      getWalletById: vi.fn().mockResolvedValue({network: 'testnet'}),
    }
    const discovery = {
      discoverCoreAddresses: vi.fn().mockImplementation(async () => {
        order.push('discover')
      }),
    }
    const walletSyncService = {startLockListen: vi.fn().mockResolvedValue(undefined)}
    const startWalletSession = vi.fn().mockImplementation(() => {
      order.push('session')
      return true
    })
    const masternodes = {rediscover: vi.fn().mockResolvedValue(undefined)}
    const handler = new SelectWallet(
      walletService as never, discovery as never, masternodes as never, walletSyncService as never, startWalletSession,
    )

    await handler.handle(null as never, 'wallet-1')

    expect(order).toEqual(['select', 'session'])
    expect(walletService.setSelectedWallet).toHaveBeenCalledWith('wallet-1')
    expect(discovery.discoverCoreAddresses).not.toHaveBeenCalled()
  })

  it('discovers the newly selected wallet when the session is already running', async () => {
    const walletService = {
      setSelectedWallet: vi.fn().mockResolvedValue(undefined),
      getWalletById: vi.fn().mockResolvedValue({network: 'testnet'}),
    }
    const discovery = {discoverCoreAddresses: vi.fn().mockResolvedValue(undefined)}
    const masternodes = {rediscover: vi.fn().mockResolvedValue(undefined)}
    const walletSyncService = {startLockListen: vi.fn().mockResolvedValue(undefined)}
    const handler = new SelectWallet(
      walletService as never, discovery as never, masternodes as never, walletSyncService as never, () => false,
    )

    await handler.handle(null as never, 'wallet-2')

    expect(discovery.discoverCoreAddresses).toHaveBeenCalledWith('wallet-2')
  })
})
