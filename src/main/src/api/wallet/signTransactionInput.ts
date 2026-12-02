import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {SigningKey} from '../../types/SigningKey'

export class SignTransactionInputHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    txHex: string,
    inputIndex: number,
    key: SigningKey,
    password: string,
  ): Promise<string> => {
    return this.walletService.signTransactionInput(walletId, txHex, inputIndex, key, password)
  }
}
