import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { ImportedMasternodeKeyDto, MasternodeDto } from '@renderer/api/types'
import {
  MASTERNODE_CACHE_NAMESPACE,
  MASTERNODE_HISTORY_NAMESPACE,
  MASTERNODE_IMPORTED_KEYS_ERROR,
  MASTERNODE_IMPORTED_KEYS_NAMESPACE,
  MASTERNODE_LOAD_ERROR,
  MASTERNODE_REFRESH_MS,
  MASTERNODE_UNMATCHED_KEYS_ERROR,
  MASTERNODE_UNMATCHED_KEYS_NAMESPACE,
  REGISTERING_MASTERNODE_STATUS,
} from '@renderer/constants/masternodes'
import { normalizeCountryCode } from '@renderer/utils/countryFlag'
import { splitServiceDisplay } from '@renderer/utils/masternodeNodes'
import {
  mergePendingMasternodes,
  prunePendingMasternodes,
  readPendingMasternodes,
  subscribePendingMasternodes,
} from '@renderer/utils/pendingMasternodes'
import {
  applyPendingDissolves,
  isCollateralSpentInTransactions,
  isHistoryDissolved,
  prunePendingDissolves,
  readPendingDissolves,
  subscribePendingDissolves,
} from '@renderer/utils/sharedDissolve'
import {
  filterActiveUnmatchedPreRegistrationKeys,
  prunePendingPreRegistrationKeys,
  readPendingPreRegistrationKeys,
  subscribePendingPreRegistrationKeys,
} from '@renderer/utils/sharedRegistration'
import { invalidateAsyncCache, prefetchAsyncCache, setAsyncCache, useAsyncWithCache } from './useAsyncWithCache'
import { useGeoInfo } from './useGeoInfo'

const dissolvedNodeCache = new Map<string, boolean>()
const inflightDissolveChecks = new Set<string>()
const dissolvedListeners = new Set<() => void>()

function dissolvedCacheKey(walletId: string, proTxHash: string): string {
  return `${walletId}:${proTxHash.toLowerCase()}`
}

function notifyDissolvedListeners(): void {
  for (const listener of [...dissolvedListeners]) listener()
}

function subscribeDissolvedNodes(listener: () => void): () => void {
  dissolvedListeners.add(listener)
  return () => {
    dissolvedListeners.delete(listener)
  }
}

export function clearDissolvedNodeCache(): void {
  dissolvedNodeCache.clear()
  inflightDissolveChecks.clear()
}

export function useMasternodes(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<MasternodeDto[] | null>(
    MASTERNODE_CACHE_NAMESPACE,
    walletId,
    () => API.getMasternodes(walletId),
    null,
    { errorMessage: MASTERNODE_LOAD_ERROR, refreshIntervalMs: MASTERNODE_REFRESH_MS }
  )
  const [pendingVersion, setPendingVersion] = useState(0)
  const [dissolvedVersion, setDissolvedVersion] = useState(0)

  useEffect(() => {
    const unsubPending = subscribePendingMasternodes(() => setPendingVersion(version => version + 1))
    const unsubDissolve = subscribePendingDissolves(() => setPendingVersion(version => version + 1))
    const unsubConfirmedDissolved = subscribeDissolvedNodes(() => setDissolvedVersion(version => version + 1))
    return () => {
      unsubPending()
      unsubDissolve()
      unsubConfirmedDissolved()
    }
  }, [])

  useEffect(() => {
    if (data != null) {
      prunePendingMasternodes(walletId, data)
      prunePendingDissolves(walletId, data)
    }
  }, [walletId, data])

  useEffect(() => {
    if (data == null || data.length === 0) return
    const localPendingHashes = new Set(
      readPendingMasternodes(walletId).map(entry => entry.proTxHash.toLowerCase()),
    )
    const candidates = data.filter((node) => {
      if (node.status !== REGISTERING_MASTERNODE_STATUS) return false
      if (localPendingHashes.has(node.proTxHash.toLowerCase())) return false
      const key = dissolvedCacheKey(walletId, node.proTxHash)
      return !dissolvedNodeCache.has(key) && !inflightDissolveChecks.has(key)
    })
    if (candidates.length === 0) return

    for (const node of candidates) {
      inflightDissolveChecks.add(dissolvedCacheKey(walletId, node.proTxHash))
    }

    const needsCoreTransactions = candidates.some(
      node => node.collateralTxid != null && node.collateralVout != null,
    )
    const txHistoryPromise = needsCoreTransactions
      ? API.getTransactions(walletId).catch(() => null)
      : Promise.resolve(null)

    let changed = false
    void Promise.all(
      candidates.map(async (node) => {
        const key = dissolvedCacheKey(walletId, node.proTxHash)
        try {
          const [history, txHistory] = await Promise.all([
            API.getMasternodeHistory(walletId, node.proTxHash).catch(() => null),
            txHistoryPromise,
          ])
          if (history !== null) {
            setAsyncCache(MASTERNODE_HISTORY_NAMESPACE, `${walletId}:${node.proTxHash}`, history)
          }
          const collateralSpent = txHistory !== null
            && isCollateralSpentInTransactions(node, txHistory.core)
          const dissolved = isHistoryDissolved(history) || collateralSpent
          if (dissolved) {
            if (dissolvedNodeCache.get(key) !== true) {
              dissolvedNodeCache.set(key, true)
              changed = true
            }
          } else if (history !== null) {
            dissolvedNodeCache.set(key, false)
          }
        } finally {
          inflightDissolveChecks.delete(key)
        }
      }),
    ).then(() => {
      if (changed) notifyDissolvedListeners()
    })
  }, [walletId, data, pendingVersion])

  const baseNodes = useMemo(
    () => applyPendingDissolves(
      mergePendingMasternodes(data, readPendingMasternodes(walletId)),
      readPendingDissolves(walletId),
    ),
    [walletId, data, pendingVersion],
  )

  const missingServiceHosts = useMemo(() => {
    const hosts: string[] = []
    for (const node of baseNodes) {
      if (normalizeCountryCode(node.countryCode) !== null) continue
      const service = splitServiceDisplay(node.serviceAddress)
      if (service.assigned && service.host !== '') hosts.push(service.host)
    }
    return hosts
  }, [baseNodes])

  const geoByHost = useGeoInfo(missingServiceHosts)

  const allNodes = useMemo(
    () => baseNodes.map((node) => {
      const existing = normalizeCountryCode(node.countryCode)
      if (existing !== null) {
        return existing === node.countryCode ? node : { ...node, countryCode: existing }
      }
      const service = splitServiceDisplay(node.serviceAddress)
      const resolved = service.assigned ? normalizeCountryCode(geoByHost[service.host]) : null
      return resolved !== null ? { ...node, countryCode: resolved } : node
    }),
    [baseNodes, geoByHost],
  )

  const nodes = useMemo(
    () => allNodes.filter(node => dissolvedNodeCache.get(dissolvedCacheKey(walletId, node.proTxHash)) !== true),
    [walletId, allNodes, dissolvedVersion],
  )

  return { nodes, allNodes, discovered: data !== null || nodes.length > 0, loading, err }
}

export function refreshMasternodes(walletId: string): Promise<void> {
  const prefix = `${walletId}:`
  for (const [key, dissolved] of [...dissolvedNodeCache.entries()]) {
    if (key.startsWith(prefix) && !dissolved) dissolvedNodeCache.delete(key)
  }
  invalidateAsyncCache(MASTERNODE_CACHE_NAMESPACE, walletId)
  return prefetchAsyncCache(MASTERNODE_CACHE_NAMESPACE, walletId, () => API.getMasternodes(walletId))
}

export function useImportedMasternodeKeys(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<ImportedMasternodeKeyDto[]>(
    MASTERNODE_IMPORTED_KEYS_NAMESPACE,
    walletId,
    () => API.getImportedMasternodeKeys(walletId),
    [],
    { errorMessage: MASTERNODE_IMPORTED_KEYS_ERROR }
  )
  return { importedKeys: data, loading, err }
}

export function refreshImportedMasternodeKeys(walletId: string): Promise<void> {
  invalidateAsyncCache(MASTERNODE_IMPORTED_KEYS_NAMESPACE, walletId)
  return prefetchAsyncCache(MASTERNODE_IMPORTED_KEYS_NAMESPACE, walletId, () => API.getImportedMasternodeKeys(walletId))
}

export function useUnmatchedImportedMasternodeKeys(walletId: string): {
  unmatchedKeys: ImportedMasternodeKeyDto[]
  resolved: boolean
  loading: boolean
  err: string | null
} {
  const { data, loading, err } = useAsyncWithCache<ImportedMasternodeKeyDto[] | null>(
    MASTERNODE_UNMATCHED_KEYS_NAMESPACE,
    walletId,
    () => API.getUnmatchedImportedMasternodeKeys(walletId),
    null,
    { errorMessage: MASTERNODE_UNMATCHED_KEYS_ERROR, refreshIntervalMs: MASTERNODE_REFRESH_MS }
  )
  const [preregVersion, setPreregVersion] = useState(0)

  useEffect(() => subscribePendingPreRegistrationKeys(() => setPreregVersion(version => version + 1)), [])

  useEffect(() => {
    if (data != null) prunePendingPreRegistrationKeys(walletId, data)
  }, [walletId, data])

  const filtered = useMemo(
    () => filterActiveUnmatchedPreRegistrationKeys(data, readPendingPreRegistrationKeys(walletId)),
    [walletId, data, preregVersion],
  )

  return { unmatchedKeys: filtered ?? [], resolved: filtered !== null, loading, err }
}

export function refreshUnmatchedImportedMasternodeKeys(walletId: string): Promise<void> {
  invalidateAsyncCache(MASTERNODE_UNMATCHED_KEYS_NAMESPACE, walletId)
  return prefetchAsyncCache(MASTERNODE_UNMATCHED_KEYS_NAMESPACE, walletId, () => API.getUnmatchedImportedMasternodeKeys(walletId))
}
