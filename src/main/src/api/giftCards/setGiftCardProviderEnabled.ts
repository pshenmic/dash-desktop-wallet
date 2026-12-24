import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardProviderId, GiftCardProviderStatus } from '../../types/GiftCards'

export class SetGiftCardProviderEnabledHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    provider: GiftCardProviderId,
    enabled: boolean,
  ): Promise<GiftCardProviderStatus[]> => {
    return this.service.setProviderEnabled(walletId, provider, enabled)
  }
}
