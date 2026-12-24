import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { SecuritySettings, SecuritySettingsUpdate } from '../../types/Security'

export class SetSecuritySettingsHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    update: SecuritySettingsUpdate,
    walletId?: string | null,
  ): Promise<SecuritySettings> => {
    return this.securityService.setSecuritySettings(update, walletId)
  }
}
