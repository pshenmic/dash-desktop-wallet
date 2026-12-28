import { IpcMainInvokeEvent } from 'electron/utility'
import {AssetLockFundingProcess} from '../../processes/AssetLockFundingProcess'
import { AssetLockFundingState } from '../../types/AssetLockFunding'

export class GetAssetLockFundingStateHandler {
  constructor(private readonly funding: AssetLockFundingProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<AssetLockFundingState> => {
    return this.funding.getState(walletId)
  }
}
