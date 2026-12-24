import { IpcMainInvokeEvent } from 'electron/utility'
import { TrezorService } from '../../services/core/TrezorService'
import { Network } from '../../types/Network'
import { TrezorPairResult } from '../../types/Trezor'

export class PairTrezorWalletHandler {
  constructor(private readonly trezorService: TrezorService) {}

  handle = async (_event: IpcMainInvokeEvent, network: Network, label?: string | null): Promise<TrezorPairResult> => {
    return this.trezorService.pairWallet(network, label)
  }
}
