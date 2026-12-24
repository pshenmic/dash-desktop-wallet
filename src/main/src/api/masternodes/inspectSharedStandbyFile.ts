import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {SharedStandbyFileInspection} from '../../types/MasternodeEnhancements'

export class InspectSharedStandbyFileHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    json: string,
  ): Promise<SharedStandbyFileInspection> => {
    return this.masternodes.inspectSharedStandbyFile(walletId, json)
  }
}
