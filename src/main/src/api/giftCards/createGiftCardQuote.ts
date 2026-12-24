import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { CreateGiftCardQuoteParams, GiftCardQuote } from '../../types/GiftCards'

export class CreateGiftCardQuoteHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    params: CreateGiftCardQuoteParams,
  ): Promise<GiftCardQuote> => {
    return this.service.createQuote(walletId, params)
  }
}
