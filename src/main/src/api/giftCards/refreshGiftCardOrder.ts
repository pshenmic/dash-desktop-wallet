import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardOrder, GiftCardProviderId } from '../../types/GiftCards'

export class RefreshGiftCardOrderHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    provider: GiftCardProviderId,
    orderId: string,
  ): Promise<GiftCardOrder> => {
    return this.service.refreshOrder(walletId, provider, orderId)
  }
}
