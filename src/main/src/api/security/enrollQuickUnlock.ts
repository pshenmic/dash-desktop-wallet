import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { EnrollQuickUnlockParams, QuickAuthResult } from '../../types/Security'

export class EnrollQuickUnlockHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    params: EnrollQuickUnlockParams,
  ): Promise<QuickAuthResult> => {
    return this.securityService.enrollQuickUnlock(params)
  }
}
