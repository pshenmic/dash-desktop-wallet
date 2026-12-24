import { useCallback, useEffect, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { TaxCategory, TransactionNoteDto } from '@renderer/api/types'
import type { UseTransactionNotesResult } from '@renderer/types/TransactionNote'

export function useTransactionNotes(walletId: string | undefined): UseTransactionNotesResult {
  const [notes, setNotes] = useState<Map<string, TransactionNoteDto>>(() => new Map())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)
  const activeWalletRef = useRef<string | undefined>(walletId)
  activeWalletRef.current = walletId

  const refresh = useCallback(async () => {
    const requestId = ++requestIdRef.current
    if (!walletId) {
      setNotes(new Map())
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const list = await API.getTransactionNotes(walletId)
      if (requestIdRef.current !== requestId) return
      setNotes(new Map(list.map((entry) => [entry.txid.toLowerCase(), entry])))
      setError(null)
    } catch (err) {
      if (requestIdRef.current !== requestId) return
      setError(err instanceof Error ? err.message : 'Failed to load transaction notes')
    } finally {
      if (requestIdRef.current === requestId) setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const saveNote = useCallback(
    async (txid: string, note: string | null, taxCategory: TaxCategory | null): Promise<TransactionNoteDto | null> => {
      if (!walletId) throw new Error('No wallet selected')
      const key = txid.trim().toLowerCase()
      const saved = await API.setTransactionNote(walletId, key, note, taxCategory)
      if (activeWalletRef.current === walletId) {
        setNotes((prev) => {
          const next = new Map(prev)
          if (saved === null) next.delete(key)
          else next.set(key, saved)
          return next
        })
      }
      return saved
    },
    [walletId],
  )

  return { notes, loading, error, saveNote, refresh }
}
