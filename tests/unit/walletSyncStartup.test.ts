import {describe, it, expect, vi} from 'vitest'
import {WalletService} from '../../src/main/src/services/wallet/WalletService'

describe('wallet sync startup', () => {
  it('finishes DashPay discovery before starting p2p sync, so no rewind follows the start', async () => {
    const order: string[] = []
    let releaseRequests!: () => void
    const pendingRequests = new Promise<void>(resolve => {
      releaseRequests = () => {
        order.push('requests')
        resolve()
      }
    })
    const identities = {
      refreshDashPayRequests: vi.fn().mockImplementation(async () => {
        await pendingRequests
      }),
    }
    const discovery = {
      discoverCoreAddresses: vi.fn().mockImplementation(async () => {
        order.push('discover')
      }),
    }
    const walletSyncService = {
      startSync: vi.fn().mockImplementation(async () => {
        order.push('start')
      }),
    }
    const service = new WalletService(
      {} as never, {} as never, {} as never, {} as never, {} as never,
      {} as never, {} as never, {} as never, {} as never, identities as never,
      {} as never, walletSyncService as never, {} as never, {} as never,
      discovery as never, {} as never, {} as never, 1,
    )

    const starting = service.startWalletSync('wallet-1')
    await new Promise(resolve => setImmediate(resolve))
    expect(walletSyncService.startSync).not.toHaveBeenCalled()

    releaseRequests()
    await starting

    expect(order).toEqual(['requests', 'discover', 'start'])
    expect(walletSyncService.startSync).toHaveBeenCalledWith('wallet-1')
  })
})
