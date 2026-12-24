import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {MasternodeWithdrawal} from '../../types/MasternodeEnhancements'

export class GetMasternodeWithdrawalsHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash?: string | null,
  ): Promise<MasternodeWithdrawal[]> => {
    return this.walletService.getMasternodeWithdrawals(walletId, proTxHash)
  }
}
