import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'
import {MyProposal} from '../../types/Governance'

export class GetMyProposalsHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<MyProposal[]> => {
    return this.governance.getMyProposals(walletId)
  }
}
