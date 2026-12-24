import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { AtmPage, AtmQuery } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class QueryExploreAtmsHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    query: AtmQuery,
  ): Promise<AtmPage> => {
    return this.service.queryAtms(network, query)
  }
}
