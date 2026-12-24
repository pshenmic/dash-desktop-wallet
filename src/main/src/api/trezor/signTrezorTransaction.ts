import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'
import { TrezorSignTransactionResult } from '../../types/Trezor'

export class SignTrezorTransactionHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, psbt: string | Uint8Array): Promise<TrezorSignTransactionResult> => {
    return this.trezorService.signTransaction(walletId, psbt)
  }
}
