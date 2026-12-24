import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { BuyProvider } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class OpenBuyDashProviderHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    provider: BuyProvider,
    network: Network,
  ): Promise<void> => {
    await this.service.openBuyDashProvider(provider, network)
  }
}
