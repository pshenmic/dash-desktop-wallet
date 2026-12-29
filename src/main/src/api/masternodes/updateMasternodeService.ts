import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { MasternodeServiceUpdate, MasternodeUpdateResult } from '../../types/Masternode'
import { requireProTxHash, serviceAddressParts } from '../../utils/providerTx'
import { classifyAddress } from '../../utils/coreAddress'
import { sendProviderTx } from './sendProviderTx'
import { WalletService } from '../../services/wallet/WalletService'

export class UpdateMasternodeServiceHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, update: MasternodeServiceUpdate, password: string): Promise<MasternodeUpdateResult> => {
    requireProTxHash(proTxHash)
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    serviceAddressParts(update.serviceAddress, wallet.network)
    if (update.operatorPayoutAddress != null) classifyAddress(update.operatorPayoutAddress, wallet.network)
    const prepared = await this.discovery.prepareUpdate(walletId, context =>
      this.masternodes.prepareServiceUpdate(context, proTxHash, update))
    return sendProviderTx(
      this.masternodes, this.walletService, this.walletSyncService, walletId, password, prepared,
    )
  }
}
