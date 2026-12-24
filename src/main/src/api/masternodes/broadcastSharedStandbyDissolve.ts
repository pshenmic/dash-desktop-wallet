import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {SharedStandbyBroadcastResult, StandbyDissolveVariant} from '../../types/MasternodeEnhancements'

export class BroadcastSharedStandbyDissolveHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    json: string,
    variant?: StandbyDissolveVariant,
  ): Promise<SharedStandbyBroadcastResult> => {
    return this.masternodes.broadcastSharedStandbyDissolve(walletId, json, variant)
  }
}
