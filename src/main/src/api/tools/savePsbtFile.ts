import { IpcMainInvokeEvent } from 'electron/utility'
import { PsbtService } from '../../services/core/PsbtService'

export class SavePsbtFileHandler {
  constructor(private readonly psbtService: PsbtService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    bytes: Uint8Array,
    suggestedName: string,
  ): Promise<boolean> => {
    return this.psbtService.savePsbtFile(bytes, suggestedName)
  }
}
