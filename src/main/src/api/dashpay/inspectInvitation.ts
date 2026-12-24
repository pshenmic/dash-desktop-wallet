import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {InvitationInspection} from '../../types/DashPayEnhancements'

export class InspectInvitationHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, input: string): Promise<InvitationInspection> => {
    return this.social.inspectInvitation(walletId, input)
  }
}
