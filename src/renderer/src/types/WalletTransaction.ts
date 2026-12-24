import type {PlatformTransaction, TaxCategory, Transaction, TransactionInput, TransactionNoteDto, TransactionOutput} from '@renderer/api/types'
import type { TaxCategoryFilter } from '@renderer/constants/transactionNotes'
import type { TxBalanceChangeFilter } from '@renderer/enums/TxBalanceChangeFilter'

export type WalletTxDto = Transaction

export type WalletTxStatus = 'success' | 'failed' | 'pending'

export interface WalletTransactionOwnership {
  walletId: string | null
  core: Set<string>
  platform: Set<string>
  identities: Set<string>
  shielded: Set<string>
}

export type PresentedPlatformTransaction = PlatformTransaction & {
  internalTransferFeeCredits?: bigint
}

export type WalletTxItem = {
  id: string
  status: WalletTxStatus
  confirmations: number
  blockHeight: number | undefined
  size: number
  kind?: 'core'
  txType: string | null
  typeLabel?: string
  title: 'Send' | 'Receive'
  internalTransfer?: boolean
  internalTransferFee?: bigint
  subtitleLabel: 'from' | 'to'
  labelValue: string
  amount: bigint
  usdAmount: string
  date: Date
  direction: 'in' | 'out'
  vin: TransactionInput[]
  vout: TransactionOutput[]
}

export type TransactionGroup = {
  date: string
  transactions: WalletTxItem[]
}

export interface TransactionCardItem {
  id: string
  status: WalletTxStatus | 'unknown'
  kind?: 'core' | 'platform'
  typeLabel?: string
  title: string
  internalTransfer?: boolean
  internalTransferFee?: bigint
  subtitleLabel: string
  labelValue: string
  amount: bigint
  date: Date | null
  direction: 'in' | 'out' | 'neutral'
  note?: string | null
  taxCategory?: TaxCategory | null
}

export interface TransactionCardAmount {
  value: string
  duffs: bigint
}

export type TransactionCardDisplay = Pick<TransactionCardItem, 'amount' | 'direction'>

export interface TransactionCardProps extends TransactionCardItem {
  fullIdentifiers?: boolean
}

export interface WalletHistoryGroup {
  date: Date | null
  transactions: WalletHistoryItem[]
}

export interface WalletHistoryWindow {
  groups: WalletHistoryGroup[]
  hasMore: boolean
  remaining: number
}

export type HistoryTransactionType = `core:${string}` | `platform:${string}`

export interface WalletHistoryItem extends TransactionCardItem {
  kind: 'core' | 'platform'
  type: HistoryTransactionType | null
  selection: SelectedTransaction
  searchValues: Array<string | null | undefined>
  searchNames?: string[]
}

export type SelectedTransaction =
  | { kind: 'core'; transaction: WalletTxItem }
  | { kind: 'platform'; hash: string }

export interface TxFilter {
  search: string
  source: 'all' | WalletHistoryItem['kind']
  balanceChange: TxBalanceChangeFilter
  type: 'all' | HistoryTransactionType
  status: 'all' | TransactionCardItem['status']
  taxCategory: TaxCategoryFilter
}

export interface TxFilterChip {
  field: Exclude<keyof TxFilter, 'search'>
  label: string
}

export interface TxTotals {
  receivedCredits: bigint
  sentCredits: bigint
}

export interface FilterOption<T extends string> {
  value: T
  label: string
}

export interface FilterSectionProps<T extends string> {
  label: string
  options: Array<FilterOption<T>>
  selected: T
  onSelect: (value: T) => void
}

export interface TransactionsFilterProps {
  active: boolean
  filter: TxFilter
  onChange: (filter: TxFilter) => void
  core: WalletTxItem[]
  platform: PlatformTransaction[]
}

export interface TransactionsListProps {
  filter: TxFilter
  onFilterChange: (filter: TxFilter) => void
  onTransactionClick: (transaction: SelectedTransaction) => void
  visibleCount: number
  onShowMore: () => void
  groups: TransactionGroup[]
  platform: PlatformTransaction[]
  platformFailed: boolean
  loading: boolean
  err: string | null
  notes?: ReadonlyMap<string, TransactionNoteDto>
  onExportClick?: () => void
}

export interface PlatformTransactionDetailProps {
  transaction: PresentedPlatformTransaction
  onBack: () => void
  noteEntry?: TransactionNoteDto | null
  onSaveNote?: (txid: string, note: string | null, taxCategory: TaxCategory | null) => Promise<TransactionNoteDto | null>
}

export type DashboardContentProps = Pick<TransactionsListProps, 'groups' | 'platform' | 'platformFailed' | 'loading' | 'err' | 'onTransactionClick'>

export interface RecentTransactionsProps {
  transactions: WalletHistoryItem[]
  onTransactionClick: (transaction: SelectedTransaction) => void
}
