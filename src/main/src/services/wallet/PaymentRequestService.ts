import {PaymentRequestDAO} from '../../database/PaymentRequestDAO'
import {PaymentRequest} from '../../types/PaymentRequest'

export class PaymentRequestService {
  constructor(private readonly paymentRequestDAO: PaymentRequestDAO) {}

  async createRequest(walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming = false): Promise<void> {
    await this.paymentRequestDAO.insertRequest(walletId, address, amountDuffs, label, message, Date.now(), lockIncoming)
  }

  async getRequests(walletId: string): Promise<PaymentRequest[]> {
    return this.paymentRequestDAO.getRequests(walletId)
  }

  async deleteRequest(walletId: string, id: number): Promise<void> {
    return this.paymentRequestDAO.deleteRequest(walletId, id)
  }
}
