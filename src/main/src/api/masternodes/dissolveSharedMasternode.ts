import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {MasternodeUpdateResult} from '../../types/Masternode'

export class DissolveSharedMasternodeHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, password: string): Promise<MasternodeUpdateResult> => {
    return this.masternodes.dissolveSharedMasternode(walletId, proTxHash, password)
  }
}
