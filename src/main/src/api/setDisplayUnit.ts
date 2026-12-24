import { IpcMainInvokeEvent } from 'electron/utility'
import { ApplicationService } from '../services/app/ApplicationService'

export class SetDisplayUnitHandler {
  private applicationService: ApplicationService

  constructor(applicationService: ApplicationService) {
    this.applicationService = applicationService
  }

  handle = async (_event: IpcMainInvokeEvent, displayUnit: string): Promise<void> => {
    const preferences = this.applicationService.preferences

    await preferences.apply({
      ...preferences.toJSON(),
      general: {
        ...preferences.general.toJSON(),
        displayUnit,
      },
    })
  }
}
