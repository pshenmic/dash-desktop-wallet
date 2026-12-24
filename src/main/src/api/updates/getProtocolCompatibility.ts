import { IpcMainInvokeEvent } from 'electron/utility'
import { UpdateService } from '../../services/app/UpdateService'
import type { ProtocolCompatibility } from '../../types/Updates'

export class GetProtocolCompatibilityHandler {
  constructor(private readonly updateService: UpdateService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId?: string | null): Promise<ProtocolCompatibility> => {
    return this.updateService.getProtocolCompatibility(walletId)
  }
}
