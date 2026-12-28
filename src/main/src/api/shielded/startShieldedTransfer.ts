import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedRecipient, ShieldedSpendSource} from '../../types/ShieldedNoteSelection'
import {ShieldedService} from '../../services/platform/ShieldedService'
import {ShieldedSpendState} from '../../types/Shielded'
import {requireShieldedRecipients} from '../../utils/shieldedNoteSelection'
export class StartShieldedTransferHandler {
  private shieldedService: ShieldedService

  constructor(shieldedService: ShieldedService) {
    this.shieldedService = shieldedService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> => {
    requireShieldedRecipients(recipients)
    return this.shieldedService.startTransfer(walletId, password, recipients, source)
  }
}
