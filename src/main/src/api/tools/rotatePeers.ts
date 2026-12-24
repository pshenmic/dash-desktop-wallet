import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'
import type {Network} from '../../types/Network'

export class RotatePeersHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, network: Network): Promise<number> =>
    this.walletRepairService.rotatePeers(network)
}
