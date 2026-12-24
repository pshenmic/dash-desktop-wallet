import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {DashPayProfile, DashPayProfileUpdate} from '../../types/DashPayEnhancements'

export class UpdateDashPayProfileHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    update: DashPayProfileUpdate,
    password: string,
  ): Promise<DashPayProfile> => {
    return this.social.updateDashPayProfile(walletId, identifier, update, password)
  }
}
