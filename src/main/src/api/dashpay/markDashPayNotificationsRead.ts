import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {DashPayNotification} from '../../types/DashPayEnhancements'

export class MarkDashPayNotificationsReadHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    ids?: string[],
  ): Promise<DashPayNotification[]> => {
    return this.social.markDashPayNotificationsRead(walletId, ids)
  }
}
