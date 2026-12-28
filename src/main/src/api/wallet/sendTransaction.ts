import { IpcMainInvokeEvent } from 'electron/utility'
import { classifyAddress, requireChangeAddress } from '../../utils/coreAddress'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { CoreSpendSource } from '../../types/CoinSelection'
import { CoreRecipient } from '../../types/CoreTransaction'
import { SendResult } from '../../types/SendResult'
import { requireCoreRecipients } from '../../utils/transferInputs'

export class SendTransactionHandler {
  private walletService: WalletService
  private walletSyncService: WalletSyncService

  constructor(walletService: WalletService, walletSyncService: WalletSyncService) {
    this.walletService = walletService
    this.walletSyncService = walletSyncService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    recipients: CoreRecipient[],
    password: string,
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<SendResult> => {
    requireCoreRecipients(recipients)
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet != null) {
      for (const recipient of recipients) {
        classifyAddress(recipient.address, wallet.network)
      }
      if (changeTo != null) requireChangeAddress(changeTo, wallet.network)
    }
    const plan = await this.walletService.prepareTransfer(walletId, recipients, source, changeTo)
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
