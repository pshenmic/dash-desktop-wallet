import { IpcMainInvokeEvent } from 'electron/utility'
import type { PlatformTokenService } from '../../services/platform/PlatformTokenService'

export class RemoveWatchedTokenHandler {
  private platformTokenService: PlatformTokenService

  constructor(platformTokenService: PlatformTokenService) {
    this.platformTokenService = platformTokenService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    tokenId: string,
  ): Promise<void> => {
    return this.platformTokenService.removeWatchedToken(walletId, tokenId)
  }
}
