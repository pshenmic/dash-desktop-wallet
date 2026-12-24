import { TxBalanceChangeFilter } from '../enums/TxBalanceChangeFilter'
import { BALANCE_CHANGE_BY_DIRECTION, TX_BALANCE_CHANGE_OPTIONS, TX_FILTER_CHIP_FIELDS, TX_FILTER_LABELS, TX_SOURCE_OPTIONS, TX_STATUS_OPTIONS, TX_TAX_CATEGORY_FILTER_OPTIONS } from '../constants/transactionFilters'
import type { PlatformTransaction } from '../api/types'
import type { FilterOption, HistoryTransactionType, TxFilter, TxFilterChip, TxTotals, WalletHistoryItem, WalletTxItem } from '../types/WalletTransaction'
import { duffsToCredits } from './balance'
import { matchesDpnsLabel, stripDpnsInput } from './dpnsLabel'
import { platformTransactionTitle } from './platformTransactions'
import { formatTransactionTypeLabel, normalizeTransactionType } from './transactionTypes'

export function formatHistoryTypeFilterLabel(value: HistoryTransactionType): string {
  if (value.startsWith('core:')) {
    const raw = value.slice('core:'.length)
    return `Core: ${formatTransactionTypeLabel(raw) ?? 'Unknown'}`
  }
  return `Evo: ${platformTransactionTitle(value.slice('platform:'.length))}`
}

export function transactionTypeOptions(
  core: ReadonlyArray<Pick<WalletTxItem, 'txType'>>,
  platform: ReadonlyArray<Pick<PlatformTransaction, 'type'>>,
  source: TxFilter['source'] = 'all',
): FilterOption<TxFilter['type']>[] {
  const coreTypes = Array.from(new Set(
    core.map((tx) => normalizeTransactionType(tx.txType)).filter((type): type is string => type !== null),
  )).sort()
  const platformTypes = Array.from(new Set(
    platform.map((tx) => tx.type.trim()).filter((type) => type !== ''),
  )).sort()
  const options: FilterOption<TxFilter['type']>[] = [
    { value: 'all', label: 'All' },
    ...coreTypes.map((type) => {
      const value = `core:${type}` as const
      return { value, label: formatHistoryTypeFilterLabel(value) }
    }),
    ...platformTypes.map((type) => {
      const value = `platform:${type}` as const
      return { value, label: formatHistoryTypeFilterLabel(value) }
    }),
  ]
  return options.filter((option) => source === 'all' || option.value === 'all' || option.value.startsWith(`${source}:`))
}

export function changeTxFilterSource(filter: TxFilter, source: TxFilter['source']): TxFilter {
  const type = source === 'all' || filter.type.startsWith(`${source}:`) ? filter.type : 'all'
  return { ...filter, source, type }
}

export function activeTxFilterChips(filter: TxFilter): TxFilterChip[] {
  const options = {
    source: TX_SOURCE_OPTIONS,
    balanceChange: TX_BALANCE_CHANGE_OPTIONS,
    status: TX_STATUS_OPTIONS,
    taxCategory: TX_TAX_CATEGORY_FILTER_OPTIONS,
  }
  const chips: TxFilterChip[] = []
  for (const field of TX_FILTER_CHIP_FIELDS) {
    if (field === 'type') {
      if (filter.type !== 'all') {
        chips.push({ field, label: `${TX_FILTER_LABELS.type}: ${formatHistoryTypeFilterLabel(filter.type)}` })
      }
      continue
    }
    const value = filter[field]
    if (value === 'all') continue
    const label = options[field].find((option) => option.value === value)?.label
    if (label !== undefined) {
      chips.push({ field, label: `${TX_FILTER_LABELS[field]}: ${label}` })
    }
  }
  return chips
}

export function matchesTxFilter(tx: WalletHistoryItem, filter: TxFilter): boolean {
  if (filter.source !== 'all' && tx.kind !== filter.source) return false
  const balanceChange = tx.amount === 0n || (tx.kind === 'core' && tx.status === 'failed')
    ? TxBalanceChangeFilter.Unchanged
    : BALANCE_CHANGE_BY_DIRECTION[tx.direction]
  if (filter.balanceChange !== TxBalanceChangeFilter.All && balanceChange !== filter.balanceChange) return false
  if (filter.type !== 'all' && tx.type !== filter.type) return false
  if (filter.status !== 'all' && tx.status !== filter.status) return false
  if (filter.taxCategory !== 'all') {
    if (filter.taxCategory === 'none' && tx.taxCategory != null) return false
    if (filter.taxCategory !== 'none' && tx.taxCategory !== filter.taxCategory) return false
  }
  const search = filter.search.trim().toLowerCase()
  const label = stripDpnsInput(search)
  return label === '' || tx.searchValues.some((value) => value?.toLowerCase().includes(search))
    || (tx.searchNames !== undefined && matchesDpnsLabel(tx.searchNames, label))
}

export function filterTransactions(transactions: WalletHistoryItem[], filter: TxFilter): WalletHistoryItem[] {
  return transactions.filter((tx) => matchesTxFilter(tx, filter))
}

export function computeTxTotals(transactions: WalletHistoryItem[]): TxTotals {
  const totals: TxTotals = { receivedCredits: 0n, sentCredits: 0n }
  for (const tx of transactions) {
    if (tx.kind === 'core' && tx.status === 'failed') continue
    const credits = tx.kind === 'core' ? duffsToCredits(tx.amount) : tx.amount
    if (tx.direction === 'in') totals.receivedCredits += credits
    if (tx.direction === 'out') totals.sentCredits += credits
  }
  return totals
}
