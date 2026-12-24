import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'

export class ClearUnlockSessionHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId?: string | null): Promise<void> => {
    this.securityService.clearUnlockSession(walletId)
  }
}
