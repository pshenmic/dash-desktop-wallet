import { IpcMainInvokeEvent } from 'electron/utility'
import { CoinJoinService } from '../../services/core/CoinJoinService'
import type { CoinJoinStatus } from '../../types/CoinJoin'

export class StartCoinJoinMixingHandler {
  constructor(private readonly coinJoinService: CoinJoinService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    password: string,
  ): Promise<CoinJoinStatus> => {
    return this.coinJoinService.startMixing(walletId, password)
  }
}
