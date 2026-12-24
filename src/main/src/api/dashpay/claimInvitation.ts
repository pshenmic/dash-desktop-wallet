import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {InvitationClaimResult} from '../../types/DashPayEnhancements'

export class ClaimInvitationHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    input: string,
    desiredUsername: string | null,
    password: string,
  ): Promise<InvitationClaimResult> => {
    return this.social.claimInvitation(walletId, input, desiredUsername, password)
  }
}
