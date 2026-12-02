import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {SigningKey} from '../../types/SigningKey'

export class GetSigningKeysHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<SigningKey[]> => {
    return this.walletService.getSigningKeys(walletId)
  }
}
