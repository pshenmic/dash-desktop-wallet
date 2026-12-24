import type {IpcMainInvokeEvent} from 'electron/utility'
import type {DexService} from '../../services/app/DexService'
import type {DexQuoteComparison, DexQuoteRequest} from '../../types/Dex'

export class GetDexQuoteHandler {
  private readonly dexService: DexService

  constructor(dexService: DexService) {
    this.dexService = dexService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, request: DexQuoteRequest): Promise<DexQuoteComparison> => {
    return this.dexService.getDexQuote(walletId, request)
  }
}
