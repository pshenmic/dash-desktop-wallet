import {IpcMainInvokeEvent} from 'electron/utility'
import {AssetLockFundingState} from '../../types/AssetLockFunding'
import {AssetLockFundingProcess} from '../../processes/AssetLockFundingProcess'

export class ResumeAssetLockFundingHandler {
  constructor(private readonly funding: AssetLockFundingProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, password: string): Promise<AssetLockFundingState> => {
    return this.funding.resume(walletId, password)
  }
}
