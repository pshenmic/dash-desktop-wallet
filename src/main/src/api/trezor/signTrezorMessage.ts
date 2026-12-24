import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'

export class SignTrezorMessageHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, address: string, message: string): Promise<string> => {
    return this.trezorService.signMessage(walletId, address, message)
  }
}
