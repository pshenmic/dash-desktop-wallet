import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectStatus } from '../../types/WalletConnect'

export class GetWalletConnectStatusHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId?: string | null): Promise<WalletConnectStatus> => {
    return this.service.getStatus(walletId)
  }
}
