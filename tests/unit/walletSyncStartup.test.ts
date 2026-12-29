import {describe, it, expect, vi} from 'vitest'
import {StartWalletSyncHandler} from '../../src/main/src/api/walletSync/startWalletSync'
import {DASHPAY_START_ATTEMPTS} from '../../src/main/src/constants/addresses'
import {IdentityService} from '../../src/main/src/services/platform/IdentityService'

describe('wallet sync startup', () => {
  it('still discovers addresses and starts sync after exhausting contact retries', async () => {
    vi.useFakeTimers()
    try {
      const identities = new IdentityService(null as never, null as never, null as never, null as never, null as never)
      const refreshDashPayRequests = vi.spyOn(identities, 'refreshDashPayRequests').mockRejectedValue(new Error('offline'))
      const discoverCoreAddresses = vi.fn()
      const startSync = vi.fn()
      const handler = new StartWalletSyncHandler(
        identities, {discoverCoreAddresses} as never, {startSync} as never,
      )
      const starting = handler.handle(null as never, 'wallet-1')
      await vi.runAllTimersAsync()
      await starting
      expect(refreshDashPayRequests).toHaveBeenCalledTimes(DASHPAY_START_ATTEMPTS)
      expect(discoverCoreAddresses).toHaveBeenCalledWith('wallet-1')
      expect(startSync).toHaveBeenCalledWith('wallet-1')
    } finally {
      vi.useRealTimers()
    }
  })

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
      tryRefreshDashPayRequests: vi.fn().mockImplementation(async () => {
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
    const handler = new StartWalletSyncHandler(identities as never, discovery as never, walletSyncService as never)
    const starting = handler.handle(null as never, 'wallet-1')
    await new Promise(resolve => setImmediate(resolve))
    expect(walletSyncService.startSync).not.toHaveBeenCalled()

    releaseRequests()
    await starting

    expect(order).toEqual(['requests', 'discover', 'start'])
    expect(walletSyncService.startSync).toHaveBeenCalledWith('wallet-1')
  })
})
