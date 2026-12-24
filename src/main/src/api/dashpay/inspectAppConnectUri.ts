import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {AppConnectInspection} from '../../types/DashPayEnhancements'

export class InspectAppConnectUriHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, uri: string): Promise<AppConnectInspection> => {
    return this.social.inspectAppConnectUri(walletId, uri)
  }
}
