import { IpcMainInvokeEvent } from 'electron/utility'
import { GovernanceService } from '../../services/core/GovernanceService'
import { isHash } from '../../utils/providerTx'

export class RefreshGovernanceHandler {
  private governance: GovernanceService

  constructor(governance: GovernanceService) {
    this.governance = governance
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proposalHash?: string): Promise<void> => {
    if (proposalHash != null && !isHash(proposalHash)) {
      throw new Error('Not a proposal hash: 64 hex characters')
    }
    return this.governance.refresh(walletId, proposalHash)
  }
}
