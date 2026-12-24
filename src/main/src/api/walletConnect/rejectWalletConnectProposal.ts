import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletConnectService } from '../../services/platform/WalletConnectService'

export class RejectWalletConnectProposalHandler {
  constructor(private readonly service: WalletConnectService) {}

  handle = async (_event: IpcMainInvokeEvent, handle: string): Promise<void> => {
    await this.service.rejectProposal(handle)
  }
}
