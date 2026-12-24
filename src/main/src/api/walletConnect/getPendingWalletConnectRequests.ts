import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectPendingRequest } from '../../types/WalletConnect'

export class GetPendingWalletConnectRequestsHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<WalletConnectPendingRequest[]> => {
    return this.service.getPendingRequests(walletId)
  }
}
