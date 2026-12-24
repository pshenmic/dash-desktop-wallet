import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {
  WithdrawAllDestination,
  WithdrawAllItemRequest,
  WithdrawAllResult,
} from '../../types/MasternodeEnhancements'

export class WithdrawAllMasternodeRewardsHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    items: WithdrawAllItemRequest[],
    destination: WithdrawAllDestination,
    password: string,
  ): Promise<WithdrawAllResult> => {
    return this.walletService.withdrawAllMasternodeRewards(walletId, items, destination, password)
  }
}
