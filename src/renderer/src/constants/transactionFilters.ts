import { TxBalanceChangeFilter } from '../enums/TxBalanceChangeFilter'
import { TX_TAX_CATEGORY_FILTER_OPTIONS } from './transactionNotes'
import type { FilterOption, TransactionCardItem, TxFilter } from '../types/WalletTransaction'

export { TX_TAX_CATEGORY_FILTER_OPTIONS }

export const DEFAULT_TX_FILTER: TxFilter = {
  source: 'all',
  balanceChange: TxBalanceChangeFilter.All,
  type: 'all',
  status: 'all',
  taxCategory: 'all',
  search: '',
}

export const BALANCE_CHANGE_BY_DIRECTION: Record<TransactionCardItem['direction'], TxBalanceChangeFilter> = {
  in: TxBalanceChangeFilter.Increase,
  out: TxBalanceChangeFilter.Decrease,
  neutral: TxBalanceChangeFilter.Unchanged,
}

export const TX_SOURCE_OPTIONS: FilterOption<TxFilter['source']>[] = [
  { value: 'all', label: 'All' },
  { value: 'core', label: 'Core' },
  { value: 'platform', label: 'Evo' },
]

export const TX_BALANCE_CHANGE_OPTIONS: FilterOption<TxFilter['balanceChange']>[] = [
  { value: TxBalanceChangeFilter.All, label: 'All' },
  { value: TxBalanceChangeFilter.Increase, label: 'Increase' },
  { value: TxBalanceChangeFilter.Decrease, label: 'Decrease' },
  { value: TxBalanceChangeFilter.Unchanged, label: 'No change' },
]

export const TX_FILTER_LABELS: Record<Exclude<keyof TxFilter, 'search'>, string> = {
  source: 'Chain',
  balanceChange: 'Balance change',
  type: 'Type',
  status: 'Status',
  taxCategory: 'Tax category',
}

export const TX_FILTER_CHIP_FIELDS: Array<Exclude<keyof TxFilter, 'search'>> = [
  'source', 'balanceChange', 'type', 'status', 'taxCategory',
]

export const TX_STATUS_OPTIONS: FilterOption<TxFilter['status']>[] = [
  { value: 'all', label: 'All' },
  { value: 'success', label: 'Success' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'unknown', label: 'Status unavailable' },
]
