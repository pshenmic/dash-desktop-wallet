import { API } from '@renderer/api'
import type { PlatformTokenBalance, PlatformTokenHistory } from '@renderer/api/types'
import { PLATFORM_TOKENS_COPY, PLATFORM_TOKENS_REFRESH_MS } from '@renderer/constants/platformTokens'
import { invalidateAsyncCache, prefetchAsyncCache, useAsyncWithCache } from './useAsyncWithCache'

const tokenCacheKey = (identityId: string | null): string => identityId ?? '__all__'

const fetchTokenBalances = (walletId: string, identityId: string | null): Promise<PlatformTokenBalance[]> =>
  API.getIdentityTokenBalances(walletId, identityId).then(rows => rows ?? [])

const fetchTokenHistory = (
  walletId: string,
  identityId: string,
  tokenId: string,
): Promise<PlatformTokenHistory> =>
  API.getTokenTransferHistory(walletId, identityId, tokenId)

export function usePlatformTokenBalances(walletId: string | undefined, identityId: string | null) {
  const scopeKey = walletId != null ? `${walletId}:${tokenCacheKey(identityId)}` : undefined
  const { data: tokens, loading, err } = useAsyncWithCache<PlatformTokenBalance[]>(
    'platformTokens',
    scopeKey,
    () => fetchTokenBalances(walletId!, identityId),
    [],
    {
      errorMessage: PLATFORM_TOKENS_COPY.loadFailed,
      refreshIntervalMs: PLATFORM_TOKENS_REFRESH_MS,
    },
  )
  return { tokens, loading, err }
}

export function refreshPlatformTokenBalances(walletId: string, identityId: string | null): Promise<void> {
  const scopeKey = `${walletId}:${tokenCacheKey(identityId)}`
  invalidateAsyncCache('platformTokens', scopeKey)
  return prefetchAsyncCache('platformTokens', scopeKey, () => fetchTokenBalances(walletId, identityId))
}

export function useTokenTransferHistory(
  walletId: string | undefined,
  identityId: string | null,
  tokenId: string | null,
) {
  const scopeKey = walletId != null && identityId != null && tokenId != null
    ? `${walletId}:${identityId}:${tokenId}`
    : undefined
  const { data: history, loading, err } = useAsyncWithCache<PlatformTokenHistory | null>(
    'platformTokenHistory',
    scopeKey,
    () => fetchTokenHistory(walletId!, identityId!, tokenId!),
    null,
    {
      errorMessage: PLATFORM_TOKENS_COPY.detailModal.historyError,
    },
  )
  return { history, loading, err }
}

export function refreshTokenTransferHistory(
  walletId: string,
  identityId: string,
  tokenId: string,
): Promise<void> {
  const scopeKey = `${walletId}:${identityId}:${tokenId}`
  invalidateAsyncCache('platformTokenHistory', scopeKey)
  return prefetchAsyncCache('platformTokenHistory', scopeKey, () => fetchTokenHistory(walletId, identityId, tokenId))
}
