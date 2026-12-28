import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedSpendSource} from '../../types/ShieldedNoteSelection'
import {ShieldedSpendProcess} from '../../processes/ShieldedSpendProcess'
import {ShieldedSpendState} from '../../types/Shielded'
import {requireShieldedRecipients} from '../../utils/shieldedNoteSelection'
export class StartShieldedWithdrawalHandler {
  constructor(private readonly spend: ShieldedSpendProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, coreAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> => {
    const recipients = [{address: coreAddress, amountCredits}]
    requireShieldedRecipients(recipients)
    return this.spend.start(walletId, password, {kind: 'shieldedWithdrawal', recipients, source})
  }
}
