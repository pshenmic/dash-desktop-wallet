import {IpcMainInvokeEvent} from 'electron/utility'
import {UsernameMarketplaceService} from '../../services/platform/UsernameMarketplaceService'
import type {MarketplaceTradeResult} from '../../types/UsernameMarketplace'

export class TransferUsernameHandler {
  private marketplace: UsernameMarketplaceService

  constructor(marketplace: UsernameMarketplaceService) {
    this.marketplace = marketplace
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    ownerIdentityId: string,
    documentId: string,
    recipientIdentityId: string,
    password: string,
  ): Promise<MarketplaceTradeResult> => {
    return this.marketplace.transfer(walletId, ownerIdentityId, documentId, recipientIdentityId, password)
  }
}
