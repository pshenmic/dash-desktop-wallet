import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { ExplorePlace } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class QueryExplorePlacesHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    text: string,
  ): Promise<ExplorePlace[]> => {
    return this.service.queryPlaces(network, text)
  }
}
