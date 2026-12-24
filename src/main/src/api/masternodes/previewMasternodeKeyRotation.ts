import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {MasternodeRegistrarUpdate} from '../../types/Masternode'
import {MasternodeKeyRotationPreview} from '../../types/MasternodeEnhancements'

export class PreviewMasternodeKeyRotationHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash: string,
    update: MasternodeRegistrarUpdate,
  ): Promise<MasternodeKeyRotationPreview> => {
    return this.masternodes.previewKeyRotation(walletId, proTxHash, update)
  }
}
