import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { DecodePsbtResult } from '../../types/Psbt'

export class CombinePsbtsHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string | null,
    inputs: Array<string | Uint8Array>,
  ): Promise<DecodePsbtResult> => {
    return this.psbtService.combinePsbts(walletId, inputs)
  }
}
