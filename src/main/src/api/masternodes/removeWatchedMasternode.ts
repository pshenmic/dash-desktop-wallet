import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'

export class RemoveWatchedMasternodeHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string): Promise<void> => {
    return this.masternodes.removeWatchedMasternode(walletId, proTxHash)
  }
}
