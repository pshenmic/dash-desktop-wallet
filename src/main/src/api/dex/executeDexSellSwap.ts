import type {IpcMainInvokeEvent} from 'electron/utility'
import type {DexService} from '../../services/app/DexService'
import type {ExecuteDexSellSwapParams, ExecuteDexSellSwapResult} from '../../types/Dex'

export class ExecuteDexSellSwapHandler {
  private readonly dexService: DexService

  constructor(dexService: DexService) {
    this.dexService = dexService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    params: ExecuteDexSellSwapParams,
    password: string,
  ): Promise<ExecuteDexSellSwapResult> => {
    return this.dexService.executeDexSellSwap(walletId, params, password)
  }
}
