import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardOrder } from '../../types/GiftCards'

export class GetGiftCardOrdersHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<GiftCardOrder[]> => {
    return this.service.getOrders(walletId)
  }
}
