import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {AppConnectGrant} from '../../types/DashPayEnhancements'

export class DisconnectAppHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    grantId: string,
    password: string,
  ): Promise<AppConnectGrant[]> => {
    return this.social.disconnectApp(walletId, grantId, password)
  }
}
