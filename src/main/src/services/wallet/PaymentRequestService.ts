import {PaymentRequestDAO} from '../../database/PaymentRequestDAO'
import {PaymentRequest} from '../../types/PaymentRequest'

export class PaymentRequestService {
  private paymentRequestDAO: PaymentRequestDAO
  private lockUtxos: ((walletId: string, address: string) => Promise<void>) | null

  constructor(paymentRequestDAO: PaymentRequestDAO, lockUtxos?: (walletId: string, address: string) => Promise<void>) {
    this.paymentRequestDAO = paymentRequestDAO
    this.lockUtxos = lockUtxos ?? null
  }

  async createRequest(walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming = false): Promise<void> {
    await this.paymentRequestDAO.insertRequest(walletId, address, amountDuffs, label, message, Date.now(), lockIncoming)
    if (lockIncoming) await this.lockUtxos?.(walletId, address)
  }

  async getRequests(walletId: string): Promise<PaymentRequest[]> {
    return this.paymentRequestDAO.getRequests(walletId)
  }

  async deleteRequest(walletId: string, id: number): Promise<void> {
    return this.paymentRequestDAO.deleteRequest(walletId, id)
  }
}
