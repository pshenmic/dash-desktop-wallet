import { useCallback, useEffect, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { MarketplaceDetailResultDto, MarketplaceNameDto } from '@renderer/api/types'
import { MARKETPLACE_PAGE_SIZE } from '@renderer/constants/dashPayMarketplace'
import { getErrorMessage } from '@renderer/utils/error'

export function useUsernameMarketplaceBrowse(walletId: string, prefix: string) {
  const [items, setItems] = useState<MarketplaceNameDto[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [scannedCount, setScannedCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const requestSeq = useRef(0)

  const load = useCallback(async (cursor: string | null, append: boolean) => {
    const seq = ++requestSeq.current
    if (append) setLoadingMore(true)
    else setLoading(true)
    setErr(null)
    try {
      const result = await API.browseMarketplaceUsernames(walletId, {
        prefix: prefix.trim() || undefined,
        limit: MARKETPLACE_PAGE_SIZE,
        startAfter: cursor,
      })
      if (seq !== requestSeq.current) return
      setItems(prev => append ? [...prev, ...result.items] : result.items)
      setNextCursor(result.nextCursor)
      setScannedCount(prev => append ? prev + result.scannedCount : result.scannedCount)
    } catch (error) {
      if (seq !== requestSeq.current) return
      setErr(getErrorMessage(error))
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [walletId, prefix])

  useEffect(() => {
    void load(null, false)
  }, [load])

  const patchItem = useCallback((updated: MarketplaceNameDto) => {
    setItems(prev => {
      const exists = prev.some(entry => entry.documentId === updated.documentId)
      if (!exists) return [updated, ...prev]
      return prev.map(entry => entry.documentId === updated.documentId ? updated : entry)
    })
  }, [])

  const retry = useCallback(() => {
    void load(null, false)
  }, [load])

  const loadMore = useCallback(() => {
    if (nextCursor == null || loadingMore) return
    void load(nextCursor, true)
  }, [load, loadingMore, nextCursor])

  return {
    items,
    nextCursor,
    scannedCount,
    loading,
    loadingMore,
    err,
    retry,
    loadMore,
    patchItem,
  }
}

export function useUsernameMarketplaceDetail(
  walletId: string,
  normalizedLabel: string | null,
  open: boolean,
) {
  const [detail, setDetail] = useState<MarketplaceDetailResultDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const requestSeq = useRef(0)

  const fetchDetail = useCallback(async () => {
    if (!open || normalizedLabel == null) return
    const seq = ++requestSeq.current
    setLoading(true)
    setErr(null)
    try {
      const result = await API.getUsernameMarketplaceDetail(walletId, normalizedLabel)
      if (seq !== requestSeq.current) return
      setDetail(result)
    } catch (error) {
      if (seq !== requestSeq.current) return
      setErr(getErrorMessage(error))
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [walletId, normalizedLabel, open])

  useEffect(() => {
    if (!open || normalizedLabel == null) {
      setDetail(null)
      setErr(null)
      setLoading(false)
      return
    }
    void fetchDetail()
  }, [fetchDetail, normalizedLabel, open])

  return { detail, setDetail, loading, err, retry: fetchDetail }
}
