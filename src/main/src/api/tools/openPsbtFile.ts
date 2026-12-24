import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'
import { PsbtFileResult } from '../../types/Psbt'

export class OpenPsbtFileHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<PsbtFileResult | null> => {
    return this.psbtService.openPsbtFile()
  }
}
