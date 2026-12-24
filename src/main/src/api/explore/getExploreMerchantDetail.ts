import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { ExploreCoord, MerchantDetail } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class GetExploreMerchantDetailHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    merchantId: string,
    at: ExploreCoord | null = null,
  ): Promise<MerchantDetail | null> => {
    return this.service.getMerchantDetail(network, merchantId, at)
  }
}
