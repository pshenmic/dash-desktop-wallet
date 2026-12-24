import type {TransactionNoteDAO} from '../../database/TransactionNoteDAO'
import type {WalletDAO} from '../../database/WalletDAO'
import type {TaxCategory, TransactionNote} from '../../types/TransactionNote'
import {requireWallet} from '../../utils/requireWallet'

export class TransactionNoteService {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly transactionNoteDAO: TransactionNoteDAO,
  ) {}

  getNotes = async (walletId: string): Promise<TransactionNote[]> => {
    await requireWallet(this.walletDAO, walletId)
    return this.transactionNoteDAO.listByWallet(walletId)
  }

  setNote = async (
    walletId: string,
    txid: string,
    note: string | null,
    taxCategory: TaxCategory | null,
  ): Promise<TransactionNote | null> => {
    await requireWallet(this.walletDAO, walletId)
    return this.transactionNoteDAO.upsert(walletId, txid, note, taxCategory)
  }
}
