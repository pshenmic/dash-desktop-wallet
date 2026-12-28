import { IpcMainInvokeEvent } from 'electron/utility'
import { classifyAddress, requireP2pkhAddress } from '../../utils/coreAddress'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeRegistration, MasternodeRegistrationPreview } from '../../types/Masternode'
import { requireBasicOperatorKey } from '../../utils/masternodeKeys'
import { requireRegistrationFields } from '../../utils/providerTx'

export class PreviewMasternodeRegistrationHandler {
  private masternodes: MasternodeService
  private walletService: WalletService

  constructor(
    masternodes: MasternodeService,
    walletService: WalletService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {
    this.masternodes = masternodes
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, registration: MasternodeRegistration): Promise<MasternodeRegistrationPreview> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    requireRegistrationFields(registration, wallet.network)
    classifyAddress(registration.payoutAddress, wallet.network)
    if (registration.ownerAddress != null) {
      requireP2pkhAddress(registration.ownerAddress, wallet.network, 'owner')
    }
    if (registration.votingAddress != null) {
      requireP2pkhAddress(registration.votingAddress, wallet.network, 'voting')
    }
    const operatorPublicKey = registration.operatorPublicKey == null
      ? null
      : requireBasicOperatorKey(registration.operatorPublicKey)
    const fundingSource = registration.fundingSource
    if (fundingSource != null && fundingSource.kind !== 'address' && fundingSource.kind !== 'outpoints') {
      throw new Error('Unknown funding source')
    }
    await this.discovery.ensureDiscovered(walletId)
    return this.masternodes.previewRegistration(walletId, {...registration, operatorPublicKey})
  }
}
