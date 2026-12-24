import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectConfigUpdate, WalletConnectStatus } from '../../types/WalletConnect'

export class SetWalletConnectConfigHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, update: WalletConnectConfigUpdate): Promise<WalletConnectStatus> => {
    return this.service.setConfig(update)
  }
}
