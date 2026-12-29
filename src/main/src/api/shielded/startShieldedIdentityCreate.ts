import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedSpendProcess} from '../../processes/ShieldedSpendProcess'
import {ShieldedSpendState} from '../../types/Shielded'
export class StartShieldedIdentityCreateHandler {
  constructor(private readonly spend: ShieldedSpendProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, denominationCredits: bigint, password: string): Promise<ShieldedSpendState> => {
    if (denominationCredits <= 0n) {
      throw new Error('Amount must be greater than zero')
    }
    return this.spend.start(walletId, password, {kind: 'identityCreateFromShielded', denominationCredits})
  }
}
