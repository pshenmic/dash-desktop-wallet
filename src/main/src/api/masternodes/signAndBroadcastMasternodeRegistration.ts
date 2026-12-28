import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeRegistrationResult } from '../../types/Masternode'
import { sendProviderTx } from './sendProviderTx'

export class SignAndBroadcastMasternodeRegistrationHandler {
  private masternodes: MasternodeService
  private walletService: WalletService
  private walletSyncService: WalletSyncService

  constructor(
    masternodes: MasternodeService,
    walletService: WalletService,
    walletSyncService: WalletSyncService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {
    this.masternodes = masternodes
    this.walletService = walletService
    this.walletSyncService = walletSyncService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, unsignedHex: string, password: string): Promise<MasternodeRegistrationResult> => {
    await this.discovery.ensureDiscovered(walletId)
    const prepared = await this.masternodes.prepareRegistration(walletId, unsignedHex)
    const result = await sendProviderTx(
      this.masternodes, this.walletService, this.walletSyncService, walletId, password, prepared,
    )
    await this.masternodes.recordRegistrationBroadcast(walletId, prepared, result.txid)
    return {proTxHash: result.txid, fee: result.fee, peersAcked: result.peersAcked}
  }
}
