import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { PaymentRequestService } from '../../services/wallet/PaymentRequestService'

export class CreatePaymentRequestHandler {
  private paymentRequestService: PaymentRequestService
  private walletService: WalletService

  constructor(paymentRequestService: PaymentRequestService, walletService: WalletService) {
    this.paymentRequestService = paymentRequestService
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming = false): Promise<void> => {
    if (typeof address !== 'string' || address.trim().length === 0) {
      throw new Error('Address is required')
    }
    if (amountDuffs != null && amountDuffs <= 0n) {
      throw new Error('Amount must be positive')
    }
    const trimmedAddress = address.trim()
    await this.paymentRequestService.createRequest(
      walletId,
      trimmedAddress,
      amountDuffs,
      label?.trim() || null,
      message?.trim() || null,
      lockIncoming,
    )
    if (lockIncoming) await this.walletService.lockAddressUtxos(walletId, trimmedAddress)
  }
}
