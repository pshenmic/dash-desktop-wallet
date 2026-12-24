import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {AvatarPreview} from '../../types/DashPayEnhancements'

export class FetchAvatarPreviewHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, url: string): Promise<AvatarPreview> => {
    return this.social.fetchAvatarPreview(url)
  }
}
