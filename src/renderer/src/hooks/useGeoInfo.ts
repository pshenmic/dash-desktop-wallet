import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import { GEO_INFO_DEBOUNCE_MS, GEO_INFO_NULL_RETRY_MS } from '@renderer/constants/countryFlag'
import type { GeoInfoCacheEntry } from '@renderer/types/CountryFlag'

const geoInfoCache = new Map<string, GeoInfoCacheEntry>()
const inflightAddresses = new Set<string>()
const listeners = new Set<() => void>()

function notifyListeners(): void {
  for (const listener of [...listeners]) listener()
}

function subscribeGeoInfo(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function needsGeoFetch(address: string, now: number): boolean {
  if (inflightAddresses.has(address)) return false
  const cached = geoInfoCache.get(address)
  return cached === undefined || now >= cached.retryAt
}

export function clearGeoInfoCache(): void {
  geoInfoCache.clear()
  inflightAddresses.clear()
}

export function useGeoInfo(addresses: string[]): Record<string, string | null> {
  const [version, setVersion] = useState(0)

  const uniqueKey = useMemo(() => {
    const unique = new Set<string>()
    for (const raw of addresses) {
      const value = raw.trim()
      if (value) unique.add(value)
    }
    return [...unique].sort().join('\0')
  }, [addresses])

  const uniqueAddresses = useMemo(
    () => (uniqueKey === '' ? [] : uniqueKey.split('\0')),
    [uniqueKey],
  )

  useEffect(() => subscribeGeoInfo(() => setVersion(current => current + 1)), [])

  useEffect(() => {
    const now = Date.now()
    const due = uniqueAddresses.filter(addr => needsGeoFetch(addr, now))
    let fetchTimer: ReturnType<typeof setTimeout> | undefined
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    if (due.length > 0) {
      fetchTimer = setTimeout(() => {
        const currentNow = Date.now()
        const toFetch = due.filter(addr => needsGeoFetch(addr, currentNow))
        if (toFetch.length === 0) return

        for (const addr of toFetch) inflightAddresses.add(addr)

        API.getGeoInfo(toFetch)
          .then((result) => {
            const resolvedAt = Date.now()
            for (const addr of toFetch) {
              const code = result[addr] ?? null
              geoInfoCache.set(addr, {
                code,
                retryAt: code !== null ? Number.POSITIVE_INFINITY : resolvedAt + GEO_INFO_NULL_RETRY_MS,
              })
            }
            notifyListeners()
          })
          .catch(() => {
            const failedAt = Date.now()
            for (const addr of toFetch) {
              if (!geoInfoCache.has(addr)) {
                geoInfoCache.set(addr, { code: null, retryAt: failedAt + GEO_INFO_NULL_RETRY_MS })
              }
            }
            notifyListeners()
          })
          .finally(() => {
            for (const addr of toFetch) inflightAddresses.delete(addr)
          })
      }, GEO_INFO_DEBOUNCE_MS)
    }

    let earliestRetryAt = Number.POSITIVE_INFINITY
    for (const addr of uniqueAddresses) {
      const entry = geoInfoCache.get(addr)
      if (entry !== undefined && Number.isFinite(entry.retryAt) && entry.retryAt > now && entry.retryAt < earliestRetryAt) {
        earliestRetryAt = entry.retryAt
      }
    }

    if (Number.isFinite(earliestRetryAt)) {
      retryTimer = setTimeout(
        () => setVersion(current => current + 1),
        Math.max(GEO_INFO_DEBOUNCE_MS, earliestRetryAt - now),
      )
    }

    return () => {
      if (fetchTimer !== undefined) clearTimeout(fetchTimer)
      if (retryTimer !== undefined) clearTimeout(retryTimer)
    }
  }, [uniqueAddresses, version])

  return useMemo(() => {
    const resolved: Record<string, string | null> = {}
    for (const addr of uniqueAddresses) {
      resolved[addr] = geoInfoCache.get(addr)?.code ?? null
    }
    return resolved
  }, [uniqueAddresses, version])
}
