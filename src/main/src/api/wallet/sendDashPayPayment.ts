import { IpcMainInvokeEvent } from 'electron/utility'
import { DUST_THRESHOLD_DUFFS } from '../../constants/chain'
import { CoreDiscoveryService } from '../../services/core/CoreDiscoveryService'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { IdentityService } from '../../services/platform/IdentityService'
import { WalletService } from '../../services/wallet/WalletService'
import { SendResult } from '../../types/SendResult'

export class SendDashPayPaymentHandler {
  private walletService: WalletService
  private identityService: IdentityService
  private coreDiscoveryService: CoreDiscoveryService
  private walletSyncService: WalletSyncService

  constructor(
    walletService: WalletService,
    identityService: IdentityService,
    coreDiscoveryService: CoreDiscoveryService,
    walletSyncService: WalletSyncService,
  ) {
    this.walletService = walletService
    this.identityService = identityService
    this.coreDiscoveryService = coreDiscoveryService
    this.walletSyncService = walletSyncService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    contactId: string,
    amountDuffs: bigint,
    password: string,
  ): Promise<SendResult> => {
    if (amountDuffs < DUST_THRESHOLD_DUFFS) {
      throw new Error(`Minimum amount per recipient is ${DUST_THRESHOLD_DUFFS.toString()} duffs`)
    }
    const recipient = await this.walletService.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const xpub = await this.identityService.dashPayContactXpub(walletId, wallet.network, seed, identifier, contactId)
      return this.coreDiscoveryService.nextDashPayPayAddress(wallet, identifier, contactId, xpub)
    })
    const plan = await this.walletService.prepareTransfer(walletId, [{address: recipient, amountDuffs}])
    const signedHex = await this.walletService.withUnlockedWallet(walletId, password, ({wallet, seed}) =>
      this.walletService.signTransaction(wallet, plan.unsignedHex, plan.inputs, seed))
    const broadcast = await this.walletSyncService.broadcastTransaction(signedHex)
    return {
      txid: broadcast.txid,
      amount: plan.amount,
      fee: plan.fee,
      changeAddress: plan.changeAddress,
      peersAcked: broadcast.peersDelivered.length,
    }
  }
}
