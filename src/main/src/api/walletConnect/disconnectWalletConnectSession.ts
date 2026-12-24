import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'

export class DisconnectWalletConnectSessionHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, topic: string): Promise<void> => {
    await this.service.disconnectSession(walletId, topic)
  }
}
