import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletRepairService} from '../../services/core/WalletRepairService'
import type {Network} from '../../types/Network'
import type {DetailedPeerInfo} from '../../types/WalletRepair'

export class GetDetailedPeersHandler {
  constructor(private readonly walletRepairService: WalletRepairService) {}

  handle = async (_event: IpcMainInvokeEvent, network: Network): Promise<DetailedPeerInfo[]> =>
    this.walletRepairService.getDetailedPeers(network)
}
