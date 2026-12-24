import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'

export class CancelTrezorRequestHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, promptId?: string | null): Promise<void> => {
    this.trezorService.cancelRequest(promptId)
  }
}
