import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {BackupResult} from '../../types/Backup'

export class CreateWalletBackupHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    password: string,
    targetPath?: string,
  ): Promise<BackupResult | null> => {
    return this.backupService.createWalletBackup(walletId, password, targetPath)
  }
}
