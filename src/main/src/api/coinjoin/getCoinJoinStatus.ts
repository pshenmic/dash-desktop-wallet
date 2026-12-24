import { IpcMainInvokeEvent } from 'electron/utility'
import { CoinJoinService } from '../../services/core/CoinJoinService'
import type { CoinJoinStatus } from '../../types/CoinJoin'

export class GetCoinJoinStatusHandler {
  constructor(private readonly coinJoinService: CoinJoinService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<CoinJoinStatus> => {
    return this.coinJoinService.getStatus(walletId)
  }
}
