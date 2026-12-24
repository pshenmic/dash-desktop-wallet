import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'

export class SubmitTrezorPinHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, promptId: string, positions: string): Promise<void> => {
    this.trezorService.submitPin(promptId, positions)
  }
}
