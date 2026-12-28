import { IpcMainInvokeEvent } from 'electron/utility'
import { Network } from '../../types/Network'
import { WalletService } from '../../services/wallet/WalletService'
import {Transaction} from "../../types/Transaction";

export class GetTransactionByHashHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, hash: string, network: Network): Promise<Transaction> => {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }
    return this.walletService.getTransactionByHash(hash, network)
  }
}
