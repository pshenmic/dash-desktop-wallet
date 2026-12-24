import { API } from '@renderer/api'
import type { DexCatalogDto, DexOrderDto } from '@renderer/api/types'
import {
  DEX_ASSETS_CACHE_NAMESPACE,
  DEX_ASSETS_LOAD_ERROR,
  DEX_ORDERS_CACHE_NAMESPACE,
  DEX_ORDERS_LOAD_ERROR,
  DEX_ORDERS_REFRESH_MS,
} from '@renderer/constants/explore'
import { invalidateAsyncCache, prefetchAsyncCache, useAsyncWithCache } from './useAsyncWithCache'

const EMPTY_CATALOG: DexCatalogDto = {
  assets: [],
  dashPriceUsd: 0,
  mayaGlobalHalt: false,
  nearError: null,
  mayaError: null,
}

export function useDexAssets(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<DexCatalogDto>(
    DEX_ASSETS_CACHE_NAMESPACE,
    walletId,
    () => API.getDexAssets(walletId),
    EMPTY_CATALOG,
    { errorMessage: DEX_ASSETS_LOAD_ERROR },
  )
  return { catalog: data, loading, err }
}

export function refreshDexAssets(walletId: string): Promise<void> {
  invalidateAsyncCache(DEX_ASSETS_CACHE_NAMESPACE, walletId)
  return prefetchAsyncCache(DEX_ASSETS_CACHE_NAMESPACE, walletId, () => API.getDexAssets(walletId))
}

export function useDexOrders(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<DexOrderDto[]>(
    DEX_ORDERS_CACHE_NAMESPACE,
    walletId,
    () => API.getDexOrders(walletId),
    [],
    { errorMessage: DEX_ORDERS_LOAD_ERROR, refreshIntervalMs: DEX_ORDERS_REFRESH_MS },
  )
  return { orders: data, loading, err }
}

export function refreshDexOrders(walletId: string): Promise<void> {
  invalidateAsyncCache(DEX_ORDERS_CACHE_NAMESPACE, walletId)
  return prefetchAsyncCache(DEX_ORDERS_CACHE_NAMESPACE, walletId, () => API.getDexOrders(walletId))
}
