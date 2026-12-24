import { IpcMainInvokeEvent } from 'electron/utility'
import type { PlatformTokenService } from '../../services/platform/PlatformTokenService'
import type { PlatformTokenHistory } from '../../types/PlatformToken'

export class GetTokenTransferHistoryHandler {
  private platformTokenService: PlatformTokenService

  constructor(platformTokenService: PlatformTokenService) {
    this.platformTokenService = platformTokenService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    tokenId: string,
  ): Promise<PlatformTokenHistory> => {
    return this.platformTokenService.getTokenTransferHistory(walletId, identityId, tokenId)
  }
}
