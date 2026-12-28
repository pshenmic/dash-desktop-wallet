import { IpcMainInvokeEvent } from 'electron/utility'
import { DUST_THRESHOLD_DUFFS } from '../../constants/chain'
import { WalletService } from '../../services/wallet/WalletService'
import { SendResult } from '../../types/SendResult'

export class SendDashPayPaymentHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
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
    return this.walletService.sendDashPayPayment(walletId, identifier, contactId, amountDuffs, password)
  }
}
