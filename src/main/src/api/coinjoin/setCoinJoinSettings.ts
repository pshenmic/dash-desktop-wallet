import { IpcMainInvokeEvent } from 'electron/utility'
import { CoinJoinService } from '../../services/core/CoinJoinService'
import type { CoinJoinSettings, CoinJoinSettingsPatch } from '../../types/CoinJoin'

export class SetCoinJoinSettingsHandler {
  constructor(private readonly coinJoinService: CoinJoinService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    patch: CoinJoinSettingsPatch,
  ): Promise<CoinJoinSettings> => {
    return this.coinJoinService.setSettings(walletId, patch)
  }
}
