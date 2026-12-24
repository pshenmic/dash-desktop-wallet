import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectSession } from '../../types/WalletConnect'

export class GetWalletConnectSessionsHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<WalletConnectSession[]> => {
    return this.service.getSessions(walletId)
  }
}
