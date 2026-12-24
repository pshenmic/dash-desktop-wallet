import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'
import { TrezorDiscoveryResult } from '../../types/Trezor'

export class ListConnectedTrezorDevicesHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<TrezorDiscoveryResult> => {
    return this.trezorService.listConnectedDevices()
  }
}
