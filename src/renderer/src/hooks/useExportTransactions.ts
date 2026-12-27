import { useCallback, useRef, useState } from 'react'
import type { Network } from '@renderer/api/types'
import { toast } from '@renderer/components/ui/Toast'
import { getErrorMessage } from '@renderer/utils/error'
import { exportTransactionsForWallet } from '@renderer/utils/exportTransactions'

export function useExportTransactions(
  walletId: string | null,
  network: Network | null,
): { exportPending: boolean; exportTransactions: () => Promise<void> } {
  const [exportPending, setExportPending] = useState(false)
  const pendingRef = useRef(false)

  const exportTransactions = useCallback(async () => {
    if (!walletId || pendingRef.current) return
    pendingRef.current = true
    setExportPending(true)
    try {
      const result = await exportTransactionsForWallet(walletId, network)
      if (result === 'empty') {
        toast.error('**No transactions to export**')
      }
    } catch (err) {
      console.error('export failed', err)
      toast.error(`**Export failed** ${getErrorMessage(err)}`)
    } finally {
      pendingRef.current = false
      setExportPending(false)
    }
  }, [walletId, network])

  return { exportPending, exportTransactions }
}
