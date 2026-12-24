import type { IpcMainInvokeEvent } from 'electron'
import type { GiftCardService } from '../../services/app/GiftCardService'
import type { GiftCardAuthResult, GiftCardEmailProviderId } from '../../types/GiftCards'

export class GiftCardVerifyAuthCodeHandler {
  constructor(private readonly service: GiftCardService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    provider: GiftCardEmailProviderId,
    email: string,
    code: string,
  ): Promise<GiftCardAuthResult> => {
    return this.service.verifyAuthCode(walletId, provider, email, code)
  }
}
