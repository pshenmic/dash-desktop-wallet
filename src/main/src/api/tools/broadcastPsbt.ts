import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { BroadcastPsbtResult } from '../../types/Psbt'

export class BroadcastPsbtHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    input: string | Uint8Array,
  ): Promise<BroadcastPsbtResult> => {
    return this.psbtService.broadcastPsbt(walletId, input)
  }
}
