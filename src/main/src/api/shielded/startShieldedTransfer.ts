import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedRecipient, ShieldedSpendSource} from '../../types/ShieldedNoteSelection'
import {ShieldedSpendProcess} from '../../processes/ShieldedSpendProcess'
import {ShieldedSpendState} from '../../types/Shielded'
import {requireShieldedRecipients} from '../../utils/shieldedNoteSelection'
export class StartShieldedTransferHandler {
  constructor(private readonly spend: ShieldedSpendProcess) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> => {
    requireShieldedRecipients(recipients)
    return this.spend.start(walletId, password, {kind: 'shieldedTransfer', recipients, source})
  }
}
