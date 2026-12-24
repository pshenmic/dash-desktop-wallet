import { IpcMainInvokeEvent } from 'electron/utility'
import type { PlatformTokenService } from '../../services/platform/PlatformTokenService'
import type { PlatformTokenBalance } from '../../types/PlatformToken'

export class GetIdentityTokenBalancesHandler {
  private platformTokenService: PlatformTokenService

  constructor(platformTokenService: PlatformTokenService) {
    this.platformTokenService = platformTokenService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string | null = null,
  ): Promise<PlatformTokenBalance[]> => {
    return this.platformTokenService.getIdentityTokenBalances(walletId, identityId)
  }
}
