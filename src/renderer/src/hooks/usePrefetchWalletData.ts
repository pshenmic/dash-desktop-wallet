import { useEffect, useRef } from 'react'
import { useAuth } from '@renderer/contexts/AuthContext'
import { prefetchIdentities } from './useIdentities'
import { prefetchAddresses, refreshAddresses } from './useAdresses'
import { prefetchPlatformAddresses } from './usePlatformAddresses'
import { prefetchShieldedAddresses, refreshShieldedAddresses } from './useShieldedAddresses'
import { prefetchReceiveRequests, refreshReceiveRequests } from './useReceiveRequests'
import { prefetchTransactions, refreshTransactions } from './useWalletTransactions'
import { prefetchBalance, refreshBalance } from './useWalletBalance'
import { invalidateAsyncCachePrefix } from './useAsyncWithCache'

export function usePrefetchWalletData(enabled = true): void {
  const { isAuthenticated, status } = useAuth()
  const walletId = status?.selectedWalletId ?? null
  const walletDataRevision = status?.walletDataRevision ?? 0
  const lastLoaded = useRef<{walletId: string; revision: number} | null>(null)

  useEffect(() => {
    if (!enabled || !isAuthenticated || !walletId) {
      lastLoaded.current = null
      return
    }

    const previous = lastLoaded.current
    lastLoaded.current = {walletId, revision: walletDataRevision}
    if (previous == null || previous.walletId !== walletId) {
      prefetchTransactions(walletId)
      prefetchBalance(walletId)
      prefetchAddresses(walletId)
      prefetchPlatformAddresses(walletId)
      prefetchShieldedAddresses(walletId)
      prefetchReceiveRequests(walletId)
      prefetchIdentities(walletId)
      return
    }
    if (previous.revision === walletDataRevision) return

    invalidateAsyncCachePrefix('operation-fee', `${walletId}:`)
    void Promise.all([
      refreshTransactions(walletId),
      refreshBalance(walletId),
      refreshAddresses(walletId),
      refreshShieldedAddresses(walletId),
      refreshReceiveRequests(walletId),
    ])
  }, [enabled, isAuthenticated, walletId, walletDataRevision])
}
