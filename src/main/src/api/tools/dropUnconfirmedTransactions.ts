import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'

export class DropUnconfirmedTransactionsHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<number> =>
    this.walletRepairService.dropUnconfirmedTransactions(walletId)
}
