import type {TAX_CATEGORIES} from '../constants/transactionNotes'

export type TaxCategory = (typeof TAX_CATEGORIES)[number]

export interface TransactionNoteRow {
  wallet_id: string
  txid: string
  note: string | null
  tax_category: string | null
  updated_at: number
}

export interface TransactionNote {
  walletId: string
  txid: string
  note: string | null
  taxCategory: TaxCategory | null
  updatedAt: number
}
