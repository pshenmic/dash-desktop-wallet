import type {IpcMainInvokeEvent} from 'electron/utility'
import type {DexService} from '../../services/app/DexService'
import type {DexOrder} from '../../types/Dex'

export class GetDexOrdersHandler {
  private readonly dexService: DexService

  constructor(dexService: DexService) {
    this.dexService = dexService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<DexOrder[]> => {
    return this.dexService.getDexOrders(walletId)
  }
}
