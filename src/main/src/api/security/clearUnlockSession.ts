import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { WalletConnectService } from '../../services/platform/WalletConnectService'

export class ClearUnlockSessionHandler {
  constructor(
    private readonly securityService: SecurityService,
    private readonly walletConnectService: WalletConnectService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId?: string | null): Promise<void> => {
    this.securityService.clearUnlockSession(walletId)
    await this.walletConnectService.handleWalletLock(walletId).catch(() => {})
  }
}
