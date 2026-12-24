import {IpcMainInvokeEvent} from 'electron/utility'
import {DashPaySocialService} from '../../services/platform/DashPaySocialService'
import type {TipAddresses, TipAddressKind} from '../../types/DashPayEnhancements'

export class SetTipAddressHandler {
  constructor(private readonly social: DashPaySocialService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    kind: TipAddressKind,
    address: string | null,
    password: string,
  ): Promise<TipAddresses> => {
    return this.social.setTipAddress(walletId, identifier, kind, address, password)
  }
}
