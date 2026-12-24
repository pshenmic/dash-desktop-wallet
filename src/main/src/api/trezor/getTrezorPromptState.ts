import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'
import { TrezorPromptState } from '../../types/Trezor'

export class GetTrezorPromptStateHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<TrezorPromptState> => {
    return this.trezorService.getPromptState()
  }
}
