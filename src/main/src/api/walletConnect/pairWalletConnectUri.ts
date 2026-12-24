import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectPairResult } from '../../types/WalletConnect'

export class PairWalletConnectUriHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, uri: string): Promise<WalletConnectPairResult> => {
    return this.service.pairUri(walletId, uri)
  }
}
