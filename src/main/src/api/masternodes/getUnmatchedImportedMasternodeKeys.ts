import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { ImportedMasternodeKey } from '../../types/Masternode'

export class GetUnmatchedImportedMasternodeKeysHandler {
  constructor(
    private readonly masternodes: MasternodeService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<ImportedMasternodeKey[] | null> => {
    await this.discovery.ensureDiscovered(walletId, false)
    return this.masternodes.getUnmatchedImportedKeys(walletId)
  }
}
