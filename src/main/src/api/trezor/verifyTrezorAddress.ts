import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'
import { TrezorVerifyAddressResult } from '../../types/Trezor'

export class VerifyTrezorAddressHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, addressIndex: number): Promise<TrezorVerifyAddressResult> => {
    return this.trezorService.verifyAddress(walletId, addressIndex)
  }
}
