import { IpcMainInvokeEvent } from 'electron/utility'
import { PaymentRequestService } from '../../services/wallet/PaymentRequestService'

export class CreatePaymentRequestHandler {
  private paymentRequestService: PaymentRequestService

  constructor(paymentRequestService: PaymentRequestService) {
    this.paymentRequestService = paymentRequestService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming = false): Promise<void> => {
    if (typeof address !== 'string' || address.trim().length === 0) {
      throw new Error('Address is required')
    }
    if (amountDuffs != null && amountDuffs <= 0n) {
      throw new Error('Amount must be positive')
    }
    return this.paymentRequestService.createRequest(
      walletId,
      address.trim(),
      amountDuffs,
      label?.trim() || null,
      message?.trim() || null,
      lockIncoming,
    )
  }
}
