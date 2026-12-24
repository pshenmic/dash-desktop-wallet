import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {BackupFileInspection} from '../../types/Backup'

export class InspectWalletFileHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    filePath?: string,
  ): Promise<BackupFileInspection | null> => {
    return this.backupService.inspectWalletFile(filePath)
  }
}
