import { IpcMainInvokeEvent } from 'electron/utility'
import { classifyAddress, requireP2pkhAddress } from '../../utils/coreAddress'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeRegistrarUpdate, MasternodeUpdateResult } from '../../types/Masternode'
import { requireBasicOperatorKey } from '../../utils/masternodeKeys'
import { requireProTxHash } from '../../utils/providerTx'
import { sendProviderTx } from './sendProviderTx'

export class UpdateMasternodeRegistrarHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate, password: string): Promise<MasternodeUpdateResult> => {
    requireProTxHash(proTxHash)
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const operatorKind: string = update.operator.kind
    if (operatorKind === 'external') {
      requireBasicOperatorKey((update.operator as {publicKey: string}).publicKey)
    } else if (operatorKind !== 'keep' && operatorKind !== 'wallet') {
      throw new Error(`Unknown operator key choice: ${JSON.stringify(operatorKind)}`)
    }
    const votingKind: string = update.voting.kind
    if (votingKind === 'external') {
      requireP2pkhAddress(
        (update.voting as {address: string}).address, wallet.network, 'voting',
      )
    } else if (votingKind !== 'keep' && votingKind !== 'wallet') {
      throw new Error(`Unknown voting key choice: ${JSON.stringify(votingKind)}`)
    }
    if (update.payoutAddress != null) {
      classifyAddress(update.payoutAddress, wallet.network)
    }
    const prepared = await this.discovery.prepareUpdate(walletId, context =>
      this.masternodes.prepareRegistrarUpdate(context, proTxHash, update))
    return sendProviderTx(
      this.masternodes, this.walletService, this.walletSyncService, walletId, password, prepared,
    )
  }
}
