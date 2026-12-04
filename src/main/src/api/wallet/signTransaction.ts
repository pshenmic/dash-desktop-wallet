import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {SignTransactionInput} from '../../types/SigningKey'

export class SignTransactionHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    txHex: string,
    inputs: SignTransactionInput[],
    password: string,
  ): Promise<string> => {
    return this.walletService.signTransaction(walletId, txHex, inputs, password)
  }
}
