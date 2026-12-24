import type {IpcMainInvokeEvent} from 'electron/utility'
import type {DexService} from '../../services/app/DexService'
import type {DexCatalog} from '../../types/Dex'

export class GetDexAssetsHandler {
  private readonly dexService: DexService

  constructor(dexService: DexService) {
    this.dexService = dexService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<DexCatalog> => {
    return this.dexService.getDexAssets(walletId)
  }
}
