import { IpcMainInvokeEvent } from 'electron/utility'
import { UpdateService } from '../../services/app/UpdateService'
import type { UpdateCheckResult } from '../../types/Updates'

export class CheckForUpdatesHandler {
  constructor(private readonly updateService: UpdateService) {}

  handle = async (_event: IpcMainInvokeEvent, force?: boolean): Promise<UpdateCheckResult> => {
    return this.updateService.checkForUpdates(Boolean(force))
  }
}
