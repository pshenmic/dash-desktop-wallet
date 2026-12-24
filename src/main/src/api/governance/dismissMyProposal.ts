import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'

export class DismissMyProposalHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, id: string): Promise<boolean> => {
    return this.governance.dismissMyProposal(walletId, id)
  }
}
