import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletConnectService } from '../../services/platform/WalletConnectService'

export class DeleteWalletHandler {
  private walletService: WalletService
  private masternodes: MasternodeService
  private walletConnect: WalletConnectService

  constructor(
    walletService: WalletService,
    masternodes: MasternodeService,
    walletConnect: WalletConnectService,
  ) {
    this.walletService = walletService
    this.masternodes = masternodes
    this.walletConnect = walletConnect
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.walletConnect.handleWalletDelete(walletId).catch(() => {})
    await this.walletService.deleteWallet(walletId)
    this.masternodes.forgetWallet(walletId)
  }
}
