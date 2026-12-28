import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import type {MasternodeDiscoveryProcess} from '../../processes/MasternodeDiscoveryProcess'
import {WalletSyncService} from '../../services/core/WalletSyncService'
import {WalletService} from '../../services/wallet/WalletService'
import {MasternodeUpdateResult} from '../../types/Masternode'
import {requireProTxHash} from '../../utils/providerTx'
import {broadcastProviderTx} from './sendProviderTx'

export class DissolveSharedMasternodeHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, password: string): Promise<MasternodeUpdateResult> => {
    requireProTxHash(proTxHash)
    const prepared = await this.discovery.prepareUpdate(walletId, context =>
      this.masternodes.prepareSharedDissolve(context, proTxHash))
    const signed = await this.walletService.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.masternodes.signSharedDissolve(prepared, seed))

    return broadcastProviderTx(this.walletSyncService, signed.txHex, signed.fee)
  }
}
