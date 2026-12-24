import {IpcMainInvokeEvent} from 'electron/utility'
import {BackupService} from '../../services/wallet/BackupService'
import {CoreImportOptions, CoreImportResult} from '../../types/Backup'
import {Network} from '../../types/Network'

export class ImportDashCoreWalletHandler {
  constructor(private readonly backupService: BackupService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    filePath: string,
    network: Network,
    password: string,
    options?: CoreImportOptions,
  ): Promise<CoreImportResult> => {
    return this.backupService.importDashCoreWallet(filePath, network, password, options)
  }
}
