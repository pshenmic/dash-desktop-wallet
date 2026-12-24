import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {RestoreBackupResult} from '../../types/Backup'
import {Network} from '../../types/Network'

export class RestoreWalletBackupHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    filePath: string,
    passphrase: string,
    expectedNetwork?: Network,
  ): Promise<RestoreBackupResult> => {
    return this.backupService.restoreWalletBackup(filePath, passphrase, expectedNetwork)
  }
}
