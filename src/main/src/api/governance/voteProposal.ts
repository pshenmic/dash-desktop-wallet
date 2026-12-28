import { IpcMainInvokeEvent } from 'electron/utility'
import { GovernanceService } from '../../services/core/GovernanceService'
import { VoteOutcome, VoteResult } from '../../types/Governance'
import { requireVoteRequest } from '../../utils/governance'

export class VoteProposalHandler {
  private governance: GovernanceService

  constructor(governance: GovernanceService) {
    this.governance = governance
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string): Promise<VoteResult[]> => {
    requireVoteRequest(proposalHash, outcome, proTxHashes)
    return this.governance.vote(walletId, proposalHash, outcome, proTxHashes, password)
  }
}
