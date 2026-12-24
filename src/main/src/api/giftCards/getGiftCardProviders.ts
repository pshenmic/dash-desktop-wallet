import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardProviderStatus } from '../../types/GiftCards'

export class GetGiftCardProvidersHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<GiftCardProviderStatus[]> => {
    return this.service.getProviders(walletId)
  }
}
