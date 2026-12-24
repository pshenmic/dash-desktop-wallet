import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useWalletTransactions } from '@renderer/hooks/useWalletTransactions'
import { useIdentities } from '@renderer/hooks/useIdentities'
import { useTransactionNotes } from '@renderer/hooks/useTransactionNotes'
import ExportTransactionsModal from '@renderer/components/pages/transactions/ExportTransactionsModal'
import TransactionsList from "@renderer/components/pages/transactions/TransactionsList"
import TransactionDetail from "@renderer/components/pages/transactions/TransactionDetail"
import PlatformTransactionDetail from '@renderer/components/pages/transactions/PlatformTransactionDetail'
import { DEFAULT_TX_FILTER } from '@renderer/constants/transactionFilters'
import { useAuth } from '@renderer/contexts/AuthContext'
import { TRANSACTIONS_REFRESH_MS } from '@renderer/constants/platformTransactions'
import { SCROLL_CONTAINER_ID } from '@renderer/constants/scrollIndicator'
import { TRANSACTIONS_PAGE_SIZE } from '@renderer/constants/transactionsPage'
import type { SelectedTransaction, TxFilter } from '@renderer/types/WalletTransaction'
import { mergeWalletTransactions } from '@renderer/utils/walletTransactions'

export default function TransactionsPage(): React.JSX.Element {
  const { status } = useAuth()
  return <TransactionsContent key={status?.selectedWalletId ?? 'none'} />
}

function TransactionsContent(): React.JSX.Element {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId ?? undefined
  const [searchParams, setSearchParams] = useSearchParams()
  const history = useWalletTransactions(walletId, TRANSACTIONS_REFRESH_MS)
  const { identities } = useIdentities(walletId)
  const { notes, saveNote } = useTransactionNotes(walletId)
  const [selectedTransaction, setSelectedTransaction] = useState<SelectedTransaction | null>(null)
  const [filter, setFilter] = useState<TxFilter>(DEFAULT_TX_FILTER)
  const [visibleCount, setVisibleCount] = useState(TRANSACTIONS_PAGE_SIZE)
  const exportOpen = searchParams.get('export') === '1'
  const listScrollTop = useRef<number | null>(null)

  const coreTransactions = useMemo(
    () => history.groups.flatMap((group) => group.transactions),
    [history.groups],
  )
  const mergedTransactions = useMemo(
    () => mergeWalletTransactions(coreTransactions, history.platform, identities, notes),
    [coreTransactions, history.platform, identities, notes],
  )

  const openExport = (): void => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('export', '1')
      return next
    }, { replace: true })
  }

  const closeExport = (): void => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('export')
      return next
    }, { replace: true })
  }

  useLayoutEffect(() => {
    const container = document.getElementById(SCROLL_CONTAINER_ID)
    if (container === null) return
    if (selectedTransaction !== null) {
      container.scrollTop = 0
      return
    }
    if (listScrollTop.current === null) return
    container.scrollTop = listScrollTop.current
    listScrollTop.current = null
  }, [selectedTransaction])

  const changeFilter = (next: TxFilter): void => {
    setFilter(next)
    setVisibleCount(TRANSACTIONS_PAGE_SIZE)
  }

  const openTransaction = (transaction: SelectedTransaction): void => {
    listScrollTop.current = document.getElementById(SCROLL_CONTAINER_ID)?.scrollTop ?? null
    setSelectedTransaction(transaction)
  }

  if (selectedTransaction?.kind === 'core') {
    const selected = selectedTransaction.transaction
    const transaction = coreTransactions
      .find(candidate => candidate.id === selected.id) ?? selected
    return (
      <div className={"flex flex-col"}>
        <TransactionDetail
          transaction={transaction}
          onBack={() => setSelectedTransaction(null)}
          noteEntry={notes.get(transaction.id.toLowerCase()) ?? null}
          onSaveNote={saveNote}
        />
      </div>
    )
  }

  const platformTransaction = selectedTransaction?.kind === 'platform'
    ? history.platform.find((transaction) => transaction.hash === selectedTransaction.hash)
    : undefined

  if (platformTransaction) {
    return (
      <PlatformTransactionDetail
        transaction={platformTransaction}
        onBack={() => setSelectedTransaction(null)}
        noteEntry={notes.get(platformTransaction.hash.toLowerCase()) ?? null}
        onSaveNote={saveNote}
      />
    )
  }

  return (
    <div className={"flex flex-col"}>
      <TransactionsList
        {...history}
        filter={filter}
        onFilterChange={changeFilter}
        onTransactionClick={openTransaction}
        visibleCount={visibleCount}
        onShowMore={() => setVisibleCount(count => count + TRANSACTIONS_PAGE_SIZE)}
        notes={notes}
        onExportClick={openExport}
      />
      <ExportTransactionsModal
        open={exportOpen}
        onClose={closeExport}
        network={status?.network ?? null}
        transactions={mergedTransactions}
        platform={history.platform}
        notes={notes}
      />
    </div>
  )
}
