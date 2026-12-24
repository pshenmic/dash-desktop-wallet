import {IpcMainInvokeEvent} from 'electron/utility'
import {UsernameMarketplaceService} from '../../services/platform/UsernameMarketplaceService'
import type {MarketplaceTradeResult} from '../../types/UsernameMarketplace'

export class PurchaseUsernameHandler {
  private marketplace: UsernameMarketplaceService

  constructor(marketplace: UsernameMarketplaceService) {
    this.marketplace = marketplace
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    buyerIdentityId: string,
    documentId: string,
    priceCredits: bigint,
    password: string,
  ): Promise<MarketplaceTradeResult> => {
    return this.marketplace.purchase(walletId, buyerIdentityId, documentId, priceCredits, password)
  }
}
