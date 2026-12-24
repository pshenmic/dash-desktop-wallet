import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectRespondParams } from '../../types/WalletConnect'

export class RespondWalletConnectRequestHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    params: WalletConnectRespondParams,
  ): Promise<void> => {
    await this.service.respondRequest(walletId, params)
  }
}
