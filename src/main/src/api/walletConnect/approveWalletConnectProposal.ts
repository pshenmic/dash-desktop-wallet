import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import type { WalletConnectSession } from '../../types/WalletConnect'

export class ApproveWalletConnectProposalHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    handle: string,
    identityIds?: string[],
  ): Promise<WalletConnectSession> => {
    return this.service.approveProposal(walletId, handle, identityIds)
  }
}
