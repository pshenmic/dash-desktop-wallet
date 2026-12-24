import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { DecodePsbtResult } from '../../types/Psbt'

export class DecodePsbtHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string | null,
    input: string | Uint8Array,
  ): Promise<DecodePsbtResult> => {
    return this.psbtService.decodePsbt(walletId, input)
  }
}
