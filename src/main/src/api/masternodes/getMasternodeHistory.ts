import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { MasternodeHistory } from '../../types/Masternode'

export class GetMasternodeHistoryHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string): Promise<MasternodeHistory | null> => {
    return this.masternodes.getHistory(walletId, proTxHash)
  }
}
