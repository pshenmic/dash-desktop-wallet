import { useCallback } from 'react'
import { API } from '@renderer/api'
import type { MasternodeStatsDto } from '@renderer/api/types'
import {
  MASTERNODE_STATS_LOAD_ERROR,
  MASTERNODE_STATS_NAMESPACE,
  MASTERNODE_STATS_REFRESH_MS,
} from '@renderer/constants/masternodes'
import { invalidateAsyncCache, prefetchAsyncCache, useAsyncWithCache } from './useAsyncWithCache'

export function refreshMasternodeStats(walletId: string): Promise<void> {
  invalidateAsyncCache(MASTERNODE_STATS_NAMESPACE, walletId)
  return prefetchAsyncCache(MASTERNODE_STATS_NAMESPACE, walletId, () => API.getMasternodeStats(walletId))
}

export function useMasternodeStats(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<MasternodeStatsDto | null>(
    MASTERNODE_STATS_NAMESPACE,
    walletId,
    () => API.getMasternodeStats(walletId),
    null,
    { errorMessage: MASTERNODE_STATS_LOAD_ERROR, refreshIntervalMs: MASTERNODE_STATS_REFRESH_MS },
  )

  const refresh = useCallback(() => refreshMasternodeStats(walletId), [walletId])

  return { stats: data, loading, err, refresh }
}
