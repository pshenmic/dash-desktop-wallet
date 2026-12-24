import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {TipAddresses} from '../../types/DashPayEnhancements'

export class GetTipAddressesHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, identifier: string): Promise<TipAddresses> => {
    return this.social.getTipAddresses(walletId, identifier)
  }
}
