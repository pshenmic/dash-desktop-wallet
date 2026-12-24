import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardOrder, PurchaseGiftCardParams } from '../../types/GiftCards'

export class PurchaseGiftCardHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    params: PurchaseGiftCardParams,
  ): Promise<GiftCardOrder> => {
    return this.service.purchaseGiftCard(walletId, params)
  }
}
