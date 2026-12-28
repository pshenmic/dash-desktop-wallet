import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreTransactionService } from '../../services/core/CoreTransactionService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeRegistrarUpdate, MasternodeUpdateResult } from '../../types/Masternode'
import { requireBasicOperatorKey } from '../../utils/masternodeKeys'
import { requireProTxHash } from '../../utils/providerTx'

export class UpdateMasternodeRegistrarHandler {
  private masternodes: MasternodeService
  private walletService: WalletService
  private coreTransactionService: CoreTransactionService

  constructor(
    masternodes: MasternodeService,
    walletService: WalletService,
    coreTransactionService: CoreTransactionService,
  ) {
    this.masternodes = masternodes
    this.walletService = walletService
    this.coreTransactionService = coreTransactionService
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
      this.coreTransactionService.requireP2pkhAddress(
        (update.voting as {address: string}).address, wallet.network, 'voting',
      )
    } else if (votingKind !== 'keep' && votingKind !== 'wallet') {
      throw new Error(`Unknown voting key choice: ${JSON.stringify(votingKind)}`)
    }
    if (update.payoutAddress != null) {
      this.coreTransactionService.classifyAddress(update.payoutAddress, wallet.network)
    }
    return this.masternodes.updateRegistrar(walletId, proTxHash, update, password)
  }
}
