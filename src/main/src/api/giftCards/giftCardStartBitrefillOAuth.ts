import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardAuthResult } from '../../types/GiftCards'

export class GiftCardStartBitrefillOAuthHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<GiftCardAuthResult> => {
    return this.service.startBitrefillOAuth(walletId)
  }
}
