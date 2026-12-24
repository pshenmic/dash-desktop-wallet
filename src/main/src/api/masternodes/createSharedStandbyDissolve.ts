import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {SharedStandbyCreateResult} from '../../types/MasternodeEnhancements'

export class CreateSharedStandbyDissolveHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash: string,
    password: string,
  ): Promise<SharedStandbyCreateResult> => {
    return this.masternodes.createSharedStandbyDissolve(walletId, proTxHash, password)
  }
}
