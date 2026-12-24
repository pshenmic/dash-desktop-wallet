import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { SignPsbtResult } from '../../types/Psbt'

export class SignPsbtHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    input: string | Uint8Array,
    password: string,
  ): Promise<SignPsbtResult> => {
    return this.psbtService.signPsbt(walletId, input, password)
  }
}
