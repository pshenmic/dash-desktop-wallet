import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { MasternodeStats } from '../../types/Masternode'

export class GetMasternodeStatsHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<MasternodeStats | null> => {
    return this.masternodes.getStats(walletId)
  }
}
