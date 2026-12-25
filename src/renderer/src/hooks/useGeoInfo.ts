import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import { GEO_INFO_DEBOUNCE_MS } from '@renderer/constants/countryFlag'

const geoInfoCache = new Map<string, string | null>()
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
    const missing = uniqueAddresses.filter(addr => !geoInfoCache.has(addr) && !inflightAddresses.has(addr))
    if (missing.length === 0) return

    const timer = setTimeout(() => {
      const toFetch = missing.filter(addr => !geoInfoCache.has(addr) && !inflightAddresses.has(addr))
      if (toFetch.length === 0) return

      for (const addr of toFetch) inflightAddresses.add(addr)

      API.getGeoInfo(toFetch)
        .then((result) => {
          for (const addr of toFetch) {
            geoInfoCache.set(addr, result[addr] ?? null)
          }
          notifyListeners()
        })
        .catch(() => {})
        .finally(() => {
          for (const addr of toFetch) inflightAddresses.delete(addr)
        })
    }, GEO_INFO_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [uniqueAddresses])

  return useMemo(() => {
    const resolved: Record<string, string | null> = {}
    for (const addr of uniqueAddresses) {
      resolved[addr] = geoInfoCache.get(addr) ?? null
    }
    return resolved
  }, [uniqueAddresses, version])
}
