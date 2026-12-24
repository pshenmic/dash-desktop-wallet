import {IpcMainInvokeEvent} from 'electron/utility'
import type {TransactionNoteService} from '../../services/wallet/TransactionNoteService'
import type {TransactionNote} from '../../types/TransactionNote'

export class GetTransactionNotesHandler {
  private transactionNoteService: TransactionNoteService

  constructor(transactionNoteService: TransactionNoteService) {
    this.transactionNoteService = transactionNoteService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<TransactionNote[]> => {
    return this.transactionNoteService.getNotes(walletId)
  }
}
