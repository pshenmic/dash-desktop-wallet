import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { FinalizePsbtResult } from '../../types/Psbt'

export class FinalizePsbtHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string | null,
    input: string | Uint8Array,
  ): Promise<FinalizePsbtResult> => {
    return this.psbtService.finalizePsbt(walletId, input)
  }
}
