import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { MasternodeHistory } from '../../types/Masternode'
import { requireProTxHash } from '../../utils/providerTx'

export class GetMasternodeHistoryHandler {
  constructor(
    private readonly masternodes: MasternodeService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string): Promise<MasternodeHistory | null> => {
    requireProTxHash(proTxHash)
    await this.discovery.ensureDiscovered(walletId)
    return this.masternodes.getHistory(walletId, proTxHash)
  }
}
