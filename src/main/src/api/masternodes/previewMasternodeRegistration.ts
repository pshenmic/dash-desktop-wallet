import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreTransactionService } from '../../services/core/CoreTransactionService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeRegistration, MasternodeRegistrationPreview } from '../../types/Masternode'
import { requireBasicOperatorKey } from '../../utils/masternodeKeys'
import { requireRegistrationFields } from '../../utils/providerTx'

export class PreviewMasternodeRegistrationHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, registration: MasternodeRegistration): Promise<MasternodeRegistrationPreview> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    requireRegistrationFields(registration, wallet.network)
    this.coreTransactionService.classifyAddress(registration.payoutAddress, wallet.network)
    if (registration.ownerAddress != null) {
      this.coreTransactionService.requireP2pkhAddress(registration.ownerAddress, wallet.network, 'owner')
    }
    if (registration.votingAddress != null) {
      this.coreTransactionService.requireP2pkhAddress(registration.votingAddress, wallet.network, 'voting')
    }
    const operatorPublicKey = registration.operatorPublicKey == null
      ? null
      : requireBasicOperatorKey(registration.operatorPublicKey)
    const fundingSource = registration.fundingSource
    if (fundingSource != null && fundingSource.kind !== 'address' && fundingSource.kind !== 'outpoints') {
      throw new Error('Unknown funding source')
    }
    return this.masternodes.previewRegistration(walletId, {...registration, operatorPublicKey})
  }
}
