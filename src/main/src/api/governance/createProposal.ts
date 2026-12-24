import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'
import {MyProposal, ProposalDraft} from '../../types/Governance'

export class CreateProposalHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, draft: ProposalDraft, password: string): Promise<MyProposal> => {
    return this.governance.createProposal(walletId, draft, password)
  }
}
