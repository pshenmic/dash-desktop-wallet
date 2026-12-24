import type { TaxCategory } from '@renderer/api/types'
import type { ExportDateRange, ExportFormat, TaxCategoryFilter } from '@renderer/types/TransactionNote'
import type { FilterOption } from '@renderer/types/WalletTransaction'

export const MAX_TRANSACTION_NOTE_CHARS = 10_000

export const TAX_CATEGORIES: readonly TaxCategory[] = [
  'income',
  'expense',
  'masternode_reward',
  'transfer',
  'gift',
  'mining',
  'trading',
]

export const TAX_CATEGORY_LABELS: Record<TaxCategory, string> = {
  income: 'Income',
  expense: 'Expense',
  masternode_reward: 'Masternode Reward',
  transfer: 'Transfer',
  gift: 'Gift',
  mining: 'Mining',
  trading: 'Trading',
}

export const TAX_CATEGORY_SELECT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'None' },
  ...TAX_CATEGORIES.map((category) => ({
    value: category,
    label: TAX_CATEGORY_LABELS[category],
  })),
]

export const TX_TAX_CATEGORY_FILTER_OPTIONS: FilterOption<TaxCategoryFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'none', label: 'None' },
  ...TAX_CATEGORIES.map((category) => ({
    value: category,
    label: TAX_CATEGORY_LABELS[category],
  })),
]

export const EXPORT_FORMAT_OPTIONS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'standard', label: 'Standard CSV' },
  { value: 'tax', label: 'Tax CSV' },
]

export const EXPORT_DATE_RANGE_OPTIONS: Array<{ value: ExportDateRange; label: string }> = [
  { value: 'all', label: 'All time' },
  { value: 'currentYear', label: 'This year' },
  { value: 'lastYear', label: 'Last year' },
  { value: 'custom', label: 'Custom' },
]

export const SHIELDED_PLATFORM_TX_TYPES = new Set<string>([
  'SHIELD',
  'UNSHIELD',
  'SHIELDED_TRANSFER',
  'IDENTITY_CREATE_FROM_SHIELDED_POOL',
])

export const STANDARD_CSV_HEADER = [
  'Date (ISO-8601)',
  'Chain',
  'Type',
  'Direction',
  'Amount (DASH)',
  'Fee (DASH)',
  'Address',
  'Transaction ID',
  'Status',
  'Confirmations',
  'Block Height',
  'Tax Category',
  'Note',
]

export const TAX_CSV_HEADER = [
  'Date (ISO-8601)',
  'Chain',
  'Type',
  'Received Amount (DASH)',
  'Sent Amount (DASH)',
  'Fee (DASH)',
  'Fiat Value',
  'Fiat Currency',
  'Tax Category',
  'Transaction ID',
  'Note',
]
