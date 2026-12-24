import type { IpcMainInvokeEvent } from 'electron/utility'
import type { ExploreDirectoryService } from '../../services/app/ExploreDirectoryService'
import type { ExploreStatus } from '../../types/Explore'
import type { Network } from '../../types/Network'

export class SetExploreConsentHandler {
  constructor(private readonly service: ExploreDirectoryService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    agreed: boolean,
    network: Network,
  ): Promise<ExploreStatus> => {
    return this.service.setConsent(Boolean(agreed), network)
  }
}
