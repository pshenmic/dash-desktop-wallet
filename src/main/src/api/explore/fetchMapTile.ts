import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { MapTileResult } from '../../types/Explore'

export class FetchMapTileHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    z: number,
    x: number,
    y: number,
  ): Promise<MapTileResult | null> => {
    return this.service.fetchMapTile(z, x, y)
  }
}
