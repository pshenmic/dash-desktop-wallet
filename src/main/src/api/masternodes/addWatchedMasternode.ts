import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {WatchedMasternode} from '../../types/MasternodeEnhancements'

export class AddWatchedMasternodeHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash: string,
    label?: string | null,
  ): Promise<WatchedMasternode> => {
    return this.masternodes.addWatchedMasternode(walletId, proTxHash, label)
  }
}
