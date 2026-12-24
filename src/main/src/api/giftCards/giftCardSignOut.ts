import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardAuthResult, GiftCardProviderId } from '../../types/GiftCards'

export class GiftCardSignOutHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    provider: GiftCardProviderId,
  ): Promise<GiftCardAuthResult> => {
    return this.service.signOut(walletId, provider)
  }
}
