import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletCredentialsService } from '../../services/wallet/WalletCredentialsService'
import { BackupService } from '../../services/wallet/BackupService'
import { Logger } from '../../utils/logger'

const log = new Logger('backups')

export class VerifyWalletPasswordHandler {
  private credentials: WalletCredentialsService
  private backupService?: BackupService
  private backedUpThisSession = new Set<string>()

  constructor(credentials: WalletCredentialsService, backupService?: BackupService) {
    this.credentials = credentials
    this.backupService = backupService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, password: string): Promise<boolean> => {
    const valid = await this.credentials.verifyWalletPassword(walletId, password)
    if (valid && this.backupService && !this.backedUpThisSession.has(walletId)) {
      this.backedUpThisSession.add(walletId)
      this.backupService.runAutomaticBackup(walletId, password).catch(err => {
        this.backedUpThisSession.delete(walletId)
        log.warn(`session automatic backup failed for ${walletId}:`, err)
      })
    }
    return valid
  }
}
