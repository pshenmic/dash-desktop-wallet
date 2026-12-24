import {IpcMainInvokeEvent} from 'electron/utility'
import type {TransactionNoteService} from '../../services/wallet/TransactionNoteService'
import type {TaxCategory, TransactionNote} from '../../types/TransactionNote'

export class SetTransactionNoteHandler {
  private transactionNoteService: TransactionNoteService

  constructor(transactionNoteService: TransactionNoteService) {
    this.transactionNoteService = transactionNoteService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    txid: string,
    note: string | null,
    taxCategory: TaxCategory | null,
  ): Promise<TransactionNote | null> => {
    return this.transactionNoteService.setNote(walletId, txid, note, taxCategory)
  }
}
