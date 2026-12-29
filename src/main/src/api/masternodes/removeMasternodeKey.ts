import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { ImportedMasternodeKey } from '../../types/Masternode'

export class RemoveMasternodeKeyHandler {
  constructor(
    private readonly masternodes: MasternodeService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, key: ImportedMasternodeKey): Promise<void> => {
    await this.masternodes.removeKey(walletId, key)
    await this.discovery.rediscover(walletId)
  }
}
