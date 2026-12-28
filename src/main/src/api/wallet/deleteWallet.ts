import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { Logger } from '../../utils/logger'

const locks = new Logger('locks')

export class DeleteWalletHandler {
  private walletService: WalletService
  private masternodes: MasternodeService
  private walletSyncService: WalletSyncService

  constructor(walletService: WalletService, masternodes: MasternodeService, walletSyncService: WalletSyncService) {
    this.walletService = walletService
    this.masternodes = masternodes
    this.walletSyncService = walletSyncService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.walletSyncService.forgetWallet(walletId)
    await this.walletService.deleteWallet(walletId)
    this.masternodes.forgetWallet(walletId)

    // The DAO may have selected a survivor, and nothing else re-listens for it.
    const selected = await this.walletService.getSelectedWallet()
    if (selected != null) {
      await this.walletSyncService.startLockListen(selected.network, selected.walletId)
        .catch(err => locks.error('failed to start lock listener:', err))
    }
  }
}
