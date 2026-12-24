import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {StashedLink} from '../../types/DashPayEnhancements'
import type {Network} from '../../types/Network'

export class ListStashedLinksHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, network: Network): Promise<StashedLink[]> => {
    return this.social.listStashedLinks(network)
  }
}
