import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreTransactionService } from '../../services/core/CoreTransactionService'
import { WalletService } from '../../services/wallet/WalletService'
import { CoreSpendSource } from '../../types/CoinSelection'
import { CoreRecipient } from '../../types/CoreTransaction'
import { SendResult } from '../../types/SendResult'
import { requireCoreRecipients } from '../../utils/transferInputs'

export class SendTransactionHandler {
  private walletService: WalletService
  private coreTransactionService: CoreTransactionService

  constructor(walletService: WalletService, coreTransactionService: CoreTransactionService) {
    this.walletService = walletService
    this.coreTransactionService = coreTransactionService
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
        this.coreTransactionService.classifyAddress(recipient.address, wallet.network)
      }
      if (changeTo != null) this.coreTransactionService.requireChangeAddress(changeTo, wallet.network)
    }
    return this.walletService.sendTransaction(walletId, recipients, password, source, changeTo)
  }
}
