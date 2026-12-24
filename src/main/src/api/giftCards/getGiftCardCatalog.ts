import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardCatalogResult } from '../../types/GiftCards'

export class GetGiftCardCatalogHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    query?: string,
  ): Promise<GiftCardCatalogResult> => {
    return this.service.getCatalog(walletId, query)
  }
}
