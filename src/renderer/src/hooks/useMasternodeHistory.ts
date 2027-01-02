import { useCallback } from 'react'
import { API } from '@renderer/api'
import type { MasternodeHistoryDto } from '@renderer/api/types'
import {
  MASTERNODE_HISTORY_LOAD_ERROR,
  MASTERNODE_HISTORY_NAMESPACE,
} from '@renderer/constants/masternodes'
import { invalidateAsyncCache, prefetchAsyncCache, useAsyncWithCache } from './useAsyncWithCache'

function historyCacheKey(walletId: string, proTxHash: string): string {
  return `${walletId}:${proTxHash}`
}

export function refreshMasternodeHistory(walletId: string, proTxHash: string): Promise<void> {
  const key = historyCacheKey(walletId, proTxHash)
  invalidateAsyncCache(MASTERNODE_HISTORY_NAMESPACE, key)
  return prefetchAsyncCache(MASTERNODE_HISTORY_NAMESPACE, key, () => API.getMasternodeHistory(walletId, proTxHash))
}

export function useMasternodeHistory(walletId: string, proTxHash: string | undefined) {
  const key = proTxHash ? historyCacheKey(walletId, proTxHash) : undefined
  const { data, loading, err } = useAsyncWithCache<MasternodeHistoryDto | null>(
    MASTERNODE_HISTORY_NAMESPACE,
    key,
    () => API.getMasternodeHistory(walletId, proTxHash!),
    null,
    { errorMessage: MASTERNODE_HISTORY_LOAD_ERROR },
  )

  const refresh = useCallback(
    () => (proTxHash ? refreshMasternodeHistory(walletId, proTxHash) : Promise.resolve()),
    [walletId, proTxHash],
  )

  return { history: data, loading, err, refresh }
}
