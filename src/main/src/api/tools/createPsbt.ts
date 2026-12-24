import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { CoreSpendSource } from '../../types/CoinSelection'
import { CoreRecipient } from '../../types/CoreTransaction'
import { CreatePsbtResult } from '../../types/Psbt'

export class CreatePsbtHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    recipients: CoreRecipient[],
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<CreatePsbtResult> => {
    return this.psbtService.createPsbt(walletId, recipients, source, changeTo)
  }
}
