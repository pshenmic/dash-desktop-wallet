import { IpcMainInvokeEvent } from 'electron/utility'
import { UpdateService } from '../../services/app/UpdateService'
import type { UpdateSettings, UpdateSettingsPatch } from '../../types/Updates'

export class SetUpdateSettingsHandler {
  constructor(private readonly updateService: UpdateService) {}

  handle = async (_event: IpcMainInvokeEvent, patch: UpdateSettingsPatch): Promise<UpdateSettings> => {
    return this.updateService.setUpdateSettings(patch)
  }
}
