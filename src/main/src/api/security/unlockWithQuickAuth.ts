import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { QuickAuthResult, UnlockWithQuickAuthParams } from '../../types/Security'

export class UnlockWithQuickAuthHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    params: UnlockWithQuickAuthParams,
  ): Promise<QuickAuthResult> => {
    return this.securityService.unlockWithQuickAuth(params)
  }
}
