import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { SecuritySettings } from '../../types/Security'

export class DisableQuickUnlockHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId?: string | null,
    mode?: 'os' | 'pin',
  ): Promise<SecuritySettings> => {
    return this.securityService.disableQuickUnlock(walletId, mode)
  }
}
