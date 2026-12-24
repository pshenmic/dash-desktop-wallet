import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {MasternodeRewardsSummary} from '../../types/MasternodeEnhancements'

export class GetMasternodeRewardsSummaryHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<MasternodeRewardsSummary> => {
    return this.walletService.getMasternodeRewardsSummary(walletId)
  }
}
