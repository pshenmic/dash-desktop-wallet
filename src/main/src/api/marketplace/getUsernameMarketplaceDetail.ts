import {IpcMainInvokeEvent} from 'electron/utility'
import {UsernameMarketplaceService} from '../../services/platform/UsernameMarketplaceService'
import type {MarketplaceDetailResult} from '../../types/UsernameMarketplace'

export class GetUsernameMarketplaceDetailHandler {
  private marketplace: UsernameMarketplaceService

  constructor(marketplace: UsernameMarketplaceService) {
    this.marketplace = marketplace
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    normalizedLabel: string,
  ): Promise<MarketplaceDetailResult | null> => {
    return this.marketplace.detail(walletId, normalizedLabel)
  }
}
