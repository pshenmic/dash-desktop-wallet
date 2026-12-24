import { IpcMainInvokeEvent } from 'electron/utility'
import { Network } from '../../types/Network'
import { WalletService } from '../../services/wallet/WalletService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { BackupService } from '../../services/wallet/BackupService'
import { Logger } from '../../utils/logger'

const log = new Logger('backups')

export class CreateWalletHandler {
  private walletService: WalletService
  private shieldedService: ShieldedService
  private backupService?: BackupService

  constructor(walletService: WalletService, shieldedService: ShieldedService, backupService?: BackupService) {
    this.walletService = walletService
    this.shieldedService = shieldedService
    this.backupService = backupService
  }

  handle = async (_event: IpcMainInvokeEvent, seedphrase: string, network: Network, password: string): Promise<string> => {
    const walletId = await this.walletService.createWallet(seedphrase, network, password)
    // Derives and persists the shielded address list for the new wallet.
    await this.shieldedService.getAddresses(walletId, password)
    if (this.backupService) {
      this.backupService.runAutomaticBackup(walletId, password).catch(err =>
        log.warn(`initial automatic backup failed for ${walletId}:`, err),
      )
    }
    return walletId
  }
}