import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedSpendSource} from '../../types/ShieldedNoteSelection'
import {ShieldedSpendProcess} from '../../processes/ShieldedSpendProcess'
import {ShieldedSpendState} from '../../types/Shielded'
import {requireShieldedRecipients} from '../../utils/shieldedNoteSelection'
export class StartShieldedUnshieldHandler {
  constructor(private readonly spend: ShieldedSpendProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> => {
    const recipients = [{address: outputAddress, amountCredits}]
    requireShieldedRecipients(recipients)
    return this.spend.start(walletId, password, {kind: 'unshield', recipients, source})
  }
}
