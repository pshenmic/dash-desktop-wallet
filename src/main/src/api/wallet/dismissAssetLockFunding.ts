import {IpcMainInvokeEvent} from 'electron/utility'
import {AssetLockFundingProcess} from '../../processes/AssetLockFundingProcess'
import {AssetLockFundingState} from '../../types/AssetLockFunding'

export class DismissAssetLockFundingHandler {
  constructor(private readonly funding: AssetLockFundingProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<AssetLockFundingState> => {
    return this.funding.dismiss(walletId)
  }
}
