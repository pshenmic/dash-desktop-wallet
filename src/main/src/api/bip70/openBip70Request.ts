import type { IpcMainInvokeEvent } from 'electron'
import { Bip70Service } from '../../services/core/Bip70Service'
import type { Bip70OpenResult } from '../../types/PaymentUri'

export class OpenBip70RequestHandler {
  constructor(private readonly bip70Service: Bip70Service) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    uri: string,
  ): Promise<Bip70OpenResult> => {
    return this.bip70Service.openRequest(walletId, uri)
  }
}
