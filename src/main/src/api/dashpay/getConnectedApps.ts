import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {AppConnectGrant} from '../../types/DashPayEnhancements'

export class GetConnectedAppsHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<AppConnectGrant[]> => {
    return this.social.getConnectedApps(walletId)
  }
}
