import { IpcMainInvokeEvent } from 'electron/utility'
import type { PlatformTokenService } from '../../services/platform/PlatformTokenService'
import type { TransferPlatformTokenParams, TransferPlatformTokenResult } from '../../types/PlatformToken'

export class TransferPlatformTokenHandler {
  private platformTokenService: PlatformTokenService

  constructor(platformTokenService: PlatformTokenService) {
    this.platformTokenService = platformTokenService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    params: TransferPlatformTokenParams,
    password: string,
  ): Promise<TransferPlatformTokenResult> => {
    return this.platformTokenService.transferPlatformToken(walletId, params, password)
  }
}
