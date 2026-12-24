import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { ExploreAction, ExploreRowKind } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class OpenExploreActionHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    network: Network,
    kind: ExploreRowKind,
    id: number,
    action: ExploreAction,
  ): Promise<void> => {
    await this.service.openExploreAction(network, kind, id, action)
  }
}
