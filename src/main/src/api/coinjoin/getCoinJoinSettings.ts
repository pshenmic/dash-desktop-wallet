import { IpcMainInvokeEvent } from 'electron/utility'
import { CoinJoinService } from '../../services/core/CoinJoinService'
import type { CoinJoinSettings } from '../../types/CoinJoin'

export class GetCoinJoinSettingsHandler {
  constructor(private readonly coinJoinService: CoinJoinService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<CoinJoinSettings> => {
    return this.coinJoinService.getSettings(walletId)
  }
}
