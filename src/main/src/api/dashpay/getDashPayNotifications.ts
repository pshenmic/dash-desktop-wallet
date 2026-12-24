import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {DashPayNotification} from '../../types/DashPayEnhancements'

export class GetDashPayNotificationsHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<DashPayNotification[]> => {
    return this.social.getDashPayNotifications(walletId)
  }
}
