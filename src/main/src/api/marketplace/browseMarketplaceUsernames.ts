import {IpcMainInvokeEvent} from 'electron/utility'
import {UsernameMarketplaceService} from '../../services/platform/UsernameMarketplaceService'
import type {MarketplaceBrowseQuery, MarketplaceBrowseResult} from '../../types/UsernameMarketplace'

export class BrowseMarketplaceUsernamesHandler {
  private marketplace: UsernameMarketplaceService

  constructor(marketplace: UsernameMarketplaceService) {
    this.marketplace = marketplace
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    query?: MarketplaceBrowseQuery,
  ): Promise<MarketplaceBrowseResult> => {
    return this.marketplace.browse(walletId, query)
  }
}
