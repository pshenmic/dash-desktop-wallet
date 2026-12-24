import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { MerchantPage, MerchantQuery } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class QueryExploreMerchantsHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    query: MerchantQuery,
  ): Promise<MerchantPage> => {
    return this.service.queryMerchants(network, query)
  }
}
