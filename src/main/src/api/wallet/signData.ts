import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {SigningKey} from '../../types/SigningKey'

export class SignDataHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    dataHex: string,
    key: SigningKey,
    password: string,
  ): Promise<string> => {
    return this.walletService.signData(walletId, dataHex, key, password)
  }
}
