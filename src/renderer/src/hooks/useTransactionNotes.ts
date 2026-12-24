import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { TaxCategory, TransactionNoteDto } from '@renderer/api/types'

export interface UseTransactionNotesResult {
  notes: Map<string, TransactionNoteDto>
  loading: boolean
  error: string | null
  saveNote: (txid: string, note: string | null, taxCategory: TaxCategory | null) => Promise<TransactionNoteDto | null>
  refresh: () => Promise<void>
}

export function useTransactionNotes(walletId: string | undefined): UseTransactionNotesResult {
  const [notes, setNotes] = useState<Map<string, TransactionNoteDto>>(() => new Map())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!walletId) {
      setNotes(new Map())
      setError(null)
      return
    }
    setLoading(true)
    try {
      const list = await API.getTransactionNotes(walletId)
      setNotes(new Map(list.map((entry) => [entry.txid.toLowerCase(), entry])))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transaction notes')
    } finally {
      setLoading(false)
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
      setNotes((prev) => {
        const next = new Map(prev)
        if (saved === null) next.delete(key)
        else next.set(key, saved)
        return next
      })
      return saved
    },
    [walletId],
  )

  return { notes, loading, error, saveNote, refresh }
}
