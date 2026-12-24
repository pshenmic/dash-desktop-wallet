import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { Network } from '../../types/Network'

export class FetchExploreLogoHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    merchantId: string,
  ): Promise<string | null> => {
    return this.service.fetchExploreLogo(network, merchantId)
  }
}
