import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'
import {ProposalDraft, ProposalPreview} from '../../types/Governance'

export class PreviewProposalHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, draft: ProposalDraft): Promise<ProposalPreview> => {
    return this.governance.previewProposal(walletId, draft)
  }
}
