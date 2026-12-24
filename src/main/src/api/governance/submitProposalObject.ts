import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'
import {MyProposal} from '../../types/Governance'

export class SubmitProposalObjectHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, id: string): Promise<MyProposal> => {
    return this.governance.submitProposalObject(walletId, id)
  }
}
