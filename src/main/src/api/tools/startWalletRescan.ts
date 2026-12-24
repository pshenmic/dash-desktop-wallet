import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'
import type {RescanStart, RescanState} from '../../types/WalletRepair'

export class StartWalletRescanHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, start: RescanStart): Promise<RescanState> =>
    this.walletRepairService.startWalletRescan(walletId, start)
}
