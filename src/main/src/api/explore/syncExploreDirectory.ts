import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { ExploreStatus } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class SyncExploreDirectoryHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    force = false,
  ): Promise<ExploreStatus> => {
    return this.service.syncDirectory(network, Boolean(force))
  }
}
