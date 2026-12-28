import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeUpdateResult, RevocationReason } from '../../types/Masternode'
import { REVOCATION_REASON_CODE } from '../../constants/chain'
import { requireProTxHash } from '../../utils/providerTx'
import { sendProviderTx } from './sendProviderTx'

export class RevokeMasternodeHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, reason: RevocationReason, password: string): Promise<MasternodeUpdateResult> => {
    requireProTxHash(proTxHash)
    if (typeof reason !== 'string' || !Object.hasOwn(REVOCATION_REASON_CODE, reason)) {
      throw new Error(`Unknown revocation reason: ${reason}`)
    }
    const prepared = await this.discovery.prepareUpdate(walletId, context =>
      this.masternodes.prepareRevoke(context, proTxHash, reason))
    return sendProviderTx(
      this.masternodes, this.walletService, this.walletSyncService, walletId, password, prepared,
    )
  }
}
