import type {Knex} from 'knex'
import {
  MAX_TRANSACTION_NOTE_CHARS,
  MAX_TRANSACTION_NOTE_TXID_LENGTH,
  TAX_CATEGORIES,
} from '../constants/transactionNotes'
import type {TaxCategory, TransactionNote, TransactionNoteRow} from '../types/TransactionNote'

const TAX_CATEGORY_SET = new Set<string>(TAX_CATEGORIES)

function normalizeTxid(txid: string): string {
  const normalized = txid.trim().toLowerCase()
  if (normalized.length === 0 || normalized.length > MAX_TRANSACTION_NOTE_TXID_LENGTH) {
    throw new Error('Invalid transaction id')
  }
  return normalized
}

function normalizeNote(note: string | null): string | null {
  if (note === null) return null
  const trimmed = note.trim()
  if (trimmed.length === 0) return null
  if ([...trimmed].length > MAX_TRANSACTION_NOTE_CHARS) {
    throw new Error(`Note exceeds maximum length of ${MAX_TRANSACTION_NOTE_CHARS} characters`)
  }
  return trimmed
}

function normalizeTaxCategory(category: TaxCategory | string | null): TaxCategory | null {
  if (category === null || category === '') return null
  if (!TAX_CATEGORY_SET.has(category)) {
    throw new Error(`Invalid tax category: ${category}`)
  }
  return category as TaxCategory
}

function fromRow(row: TransactionNoteRow): TransactionNote {
  return {
    walletId: row.wallet_id,
    txid: row.txid,
    note: row.note,
    taxCategory: row.tax_category === null ? null : normalizeTaxCategory(row.tax_category),
    updatedAt: row.updated_at,
  }
}

export class TransactionNoteDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  listByWallet = async (walletId: string): Promise<TransactionNote[]> => {
    const rows = await this.knex<TransactionNoteRow>('transaction_notes')
      .select('wallet_id', 'txid', 'note', 'tax_category', 'updated_at')
      .where('wallet_id', walletId)
      .orderBy('txid', 'asc')
    return rows.map(fromRow)
  }

  upsert = async (
    walletId: string,
    txid: string,
    note: string | null,
    taxCategory: TaxCategory | null,
    updatedAt: number = Math.floor(Date.now() / 1000),
  ): Promise<TransactionNote | null> => {
    const normalizedTxid = normalizeTxid(txid)
    const normalizedNote = normalizeNote(note)
    const normalizedCategory = normalizeTaxCategory(taxCategory)

    if (normalizedNote === null && normalizedCategory === null) {
      await this.knex('transaction_notes')
        .where({wallet_id: walletId, txid: normalizedTxid})
        .delete()
      return null
    }

    const row: TransactionNoteRow = {
      wallet_id: walletId,
      txid: normalizedTxid,
      note: normalizedNote,
      tax_category: normalizedCategory,
      updated_at: updatedAt,
    }

    await this.knex('transaction_notes')
      .insert(row)
      .onConflict(['wallet_id', 'txid'])
      .merge({
        note: row.note,
        tax_category: row.tax_category,
        updated_at: row.updated_at,
      })

    return fromRow(row)
  }

  delete = async (walletId: string, txid: string): Promise<void> => {
    await this.knex('transaction_notes')
      .where({wallet_id: walletId, txid: normalizeTxid(txid)})
      .delete()
  }
}
