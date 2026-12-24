import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {AutomaticBackupEntry} from '../../types/Backup'

export class ListAutomaticBackupsHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId?: string,
  ): Promise<AutomaticBackupEntry[]> => {
    return this.backupService.listAutomaticBackups(walletId)
  }
}
