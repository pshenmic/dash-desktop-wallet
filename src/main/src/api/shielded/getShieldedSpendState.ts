import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedSpendProcess} from '../../processes/ShieldedSpendProcess'
import {ShieldedSpendState} from '../../types/Shielded'
export class GetShieldedSpendStateHandler {
  constructor(private readonly spend: ShieldedSpendProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<ShieldedSpendState> => {
    return this.spend.getState(walletId)
  }
}
