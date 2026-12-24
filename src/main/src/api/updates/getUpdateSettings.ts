import { IpcMainInvokeEvent } from 'electron/utility'
import { UpdateService } from '../../services/app/UpdateService'
import type { UpdateSettings } from '../../types/Updates'

export class GetUpdateSettingsHandler {
  constructor(private readonly updateService: UpdateService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<UpdateSettings> => {
    return this.updateService.getUpdateSettings()
  }
}
