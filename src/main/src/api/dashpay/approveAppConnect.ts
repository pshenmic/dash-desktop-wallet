import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {AppConnectApprovalResult} from '../../types/DashPayEnhancements'

export class ApproveAppConnectHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    uri: string,
    password: string,
  ): Promise<AppConnectApprovalResult> => {
    return this.social.approveAppConnect(walletId, identifier, uri, password)
  }
}
