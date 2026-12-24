import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'
import type {RescanState} from '../../types/WalletRepair'

export class CancelWalletRescanHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<RescanState> =>
    this.walletRepairService.cancelWalletRescan(walletId)
}
