import {IpcMainInvokeEvent} from 'electron/utility'
import {GovernanceService} from '../../services/core/GovernanceService'
import {GovernanceClockInfo} from '../../types/Governance'

export class GetGovernanceClockInfoHandler {
  constructor(private readonly governance: GovernanceService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<GovernanceClockInfo> => {
    return this.governance.getGovernanceClockInfo(walletId)
  }
}
