import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {StashedLink} from '../../types/DashPayEnhancements'
import type {Network} from '../../types/Network'

export class StashDashPayLinkHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, network: Network, uri: string): Promise<StashedLink> => {
    return this.social.stashDashPayLink(network, uri)
  }
}
