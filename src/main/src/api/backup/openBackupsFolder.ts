import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'

export class OpenBackupsFolderHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<string> => {
    return this.backupService.openBackupsFolder()
  }
}
