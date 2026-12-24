import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {BackupPolicy} from '../../types/Backup'

export class GetBackupPolicyHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<BackupPolicy> => {
    return this.backupService.getBackupPolicy()
  }
}
