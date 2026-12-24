import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {CoreExportFormat, CoreExportResult} from '../../types/Backup'

export class ExportDashCoreWalletHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    format: CoreExportFormat,
    password: string,
    targetPath?: string,
  ): Promise<CoreExportResult | null> => {
    return this.backupService.exportDashCoreWallet(walletId, format, password, targetPath)
  }
}
