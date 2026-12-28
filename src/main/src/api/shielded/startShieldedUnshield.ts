import { IpcMainInvokeEvent } from 'electron/utility'
import {ShieldedSpendSource} from '../../types/ShieldedNoteSelection'
import {ShieldedService} from '../../services/platform/ShieldedService'
import {ShieldedSpendState} from '../../types/Shielded'
import {requireShieldedRecipients} from '../../utils/shieldedNoteSelection'
export class StartShieldedUnshieldHandler {
  private shieldedService: ShieldedService

  constructor(shieldedService: ShieldedService) {
    this.shieldedService = shieldedService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> => {
    requireShieldedRecipients([{address: outputAddress, amountCredits}])
    return this.shieldedService.startUnshield(walletId, password, outputAddress, amountCredits, source)
  }
}
