import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {BackupPolicy} from '../../types/Backup'

export class SetBackupPolicyHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (_event: IpcMainInvokeEvent, keep: number): Promise<BackupPolicy> => {
    return this.backupService.setBackupPolicy(keep)
  }
}
