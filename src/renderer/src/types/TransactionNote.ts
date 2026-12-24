import type { PlatformTransaction, TaxCategory, TransactionNoteDto } from '@renderer/api/types'
import type { WalletHistoryItem } from './WalletTransaction'

export type ExportFormat = 'standard' | 'tax'
export type ExportDateRange = 'all' | 'currentYear' | 'lastYear' | 'custom'
export type TaxCategoryFilter = 'all' | 'none' | TaxCategory

export interface ExportFilterOptions {
  dateRange: ExportDateRange
  customStart?: string
  customEnd?: string
  includePlatform: boolean
  includeShielded: boolean
  now?: Date
}

export interface ExportCsvOptions {
  fiatRate?: number | null
  fiatCurrency?: string | null
  platformByHash?: ReadonlyMap<string, PlatformTransaction>
}

export interface ExportSummaryCounts {
  total: number
  core: number
  platform: number
  shielded: number
}

export interface UseTransactionNotesResult {
  notes: Map<string, TransactionNoteDto>
  loading: boolean
  error: string | null
  saveNote: (txid: string, note: string | null, taxCategory: TaxCategory | null) => Promise<TransactionNoteDto | null>
  refresh: () => Promise<void>
}

export interface TransactionNoteSectionProps {
  txid: string
  noteEntry?: TransactionNoteDto | null
  onSave?: (txid: string, note: string | null, taxCategory: TaxCategory | null) => Promise<TransactionNoteDto | null>
}

export interface ExportTransactionsModalProps {
  open: boolean
  onClose: () => void
  transactions: readonly WalletHistoryItem[]
  platform: readonly PlatformTransaction[]
  notes: ReadonlyMap<string, TransactionNoteDto>
}
