import { IpcMainInvokeEvent } from 'electron/utility'
import { CoinJoinService } from '../../services/core/CoinJoinService'
import type { MixedUtxo } from '../../types/CoinJoin'

export class GetMixedUtxosHandler {
  constructor(private readonly coinJoinService: CoinJoinService) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<MixedUtxo[]> => {
    return this.coinJoinService.getMixedUtxos(walletId)
  }
}
