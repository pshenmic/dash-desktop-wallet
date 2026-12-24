import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {DashPayProfile} from '../../types/DashPayEnhancements'

export class GetDashPayProfileHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, identifier: string): Promise<DashPayProfile> => {
    return this.social.getDashPayProfile(walletId, identifier)
  }
}
