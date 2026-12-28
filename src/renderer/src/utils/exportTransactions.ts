import { API } from '@renderer/api'
import type { Network, Transaction } from '@renderer/api/types'
import type { ExportTransactionsResult } from '@renderer/types/AppMenu'
import { CsvTxRow, transactionsToCsv } from './csv'

export function coreTransactionsToCsvRows(core: readonly Transaction[]): CsvTxRow[] {
  return core.map((tx) => ({
    date: new Date(tx.date),
    direction: tx.direction === 1 ? 'in' : 'out',
    amountDuffs: tx.transferAmount,
    address: tx.address,
    txid: tx.txid,
    status: tx.status,
    confirmations: tx.confirmations,
    blockHeight: tx.blockHeight,
  }))
}

export function exportTransactionsFileName(network: Network | null, date: Date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10)
  return `dash-transactions-${network ?? 'wallet'}-${stamp}.csv`
}

export async function exportTransactionsForWallet(
  walletId: string,
  network: Network | null,
): Promise<ExportTransactionsResult> {
  const { core } = await API.getTransactions(walletId)
  const rows = coreTransactionsToCsvRows(core)
  if (rows.length === 0) return 'empty'
  const csv = transactionsToCsv(rows)
  const saved = await API.saveTextFile(exportTransactionsFileName(network), csv)
  return saved ? 'saved' : 'cancelled'
}
