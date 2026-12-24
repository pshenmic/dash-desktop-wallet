import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'

export class SubmitTrezorPassphraseHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, promptId: string, passphrase: string, confirmation?: string | null): Promise<void> => {
    this.trezorService.submitPassphrase(promptId, passphrase, confirmation)
  }
}
