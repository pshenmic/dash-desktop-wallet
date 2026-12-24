import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'

export class AbandonTransactionHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, txid: string): Promise<boolean> =>
    this.walletRepairService.abandonTransaction(walletId, txid)
}
