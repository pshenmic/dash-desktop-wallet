import { IpcMainInvokeEvent } from 'electron/utility'
import type { PlatformTokenService } from '../../services/platform/PlatformTokenService'
import type { PlatformTokenInfo } from '../../types/PlatformToken'

export class AddWatchedTokenHandler {
  private platformTokenService: PlatformTokenService

  constructor(platformTokenService: PlatformTokenService) {
    this.platformTokenService = platformTokenService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    tokenId: string,
  ): Promise<PlatformTokenInfo> => {
    return this.platformTokenService.addWatchedToken(walletId, tokenId)
  }
}
