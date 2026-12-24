import type { IpcMainInvokeEvent } from 'electron'
import { Bip70Service } from '../../services/core/Bip70Service'
import type { Bip70PaymentResult } from '../../types/PaymentUri'

export class SubmitBip70PaymentHandler {
  constructor(private readonly bip70Service: Bip70Service) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    requestId: string,
    password: string,
  ): Promise<Bip70PaymentResult> => {
    return this.bip70Service.submitPayment(walletId, requestId, password)
  }
}
