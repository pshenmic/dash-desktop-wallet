import type {IpcMainInvokeEvent} from 'electron/utility'
import type {DexService} from '../../services/app/DexService'
import type {CreateDexSwapOrderParams, DexOrder} from '../../types/Dex'

export class CreateDexSwapOrderHandler {
  private readonly dexService: DexService

  constructor(dexService: DexService) {
    this.dexService = dexService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, params: CreateDexSwapOrderParams): Promise<DexOrder> => {
    return this.dexService.createDexSwapOrder(walletId, params)
  }
}
