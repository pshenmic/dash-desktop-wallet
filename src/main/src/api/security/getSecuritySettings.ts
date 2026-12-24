import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { SecuritySettings } from '../../types/Security'

export class GetSecuritySettingsHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId?: string | null): Promise<SecuritySettings> => {
    return this.securityService.getSecuritySettings(walletId)
  }
}
