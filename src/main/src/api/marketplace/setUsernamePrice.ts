import {IpcMainInvokeEvent} from 'electron/utility'
import {UsernameMarketplaceService} from '../../services/platform/UsernameMarketplaceService'
import type {MarketplaceTradeResult} from '../../types/UsernameMarketplace'

export class SetUsernamePriceHandler {
  private marketplace: UsernameMarketplaceService

  constructor(marketplace: UsernameMarketplaceService) {
    this.marketplace = marketplace
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    documentId: string,
    priceCredits: bigint | null,
    password: string,
  ): Promise<MarketplaceTradeResult> => {
    return this.marketplace.setPrice(walletId, identityId, documentId, priceCredits, password)
  }
}
