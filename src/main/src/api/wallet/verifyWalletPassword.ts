import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletCredentialsService } from '../../services/wallet/WalletCredentialsService'
import { SecurityService } from '../../services/app/SecurityService'

export class VerifyWalletPasswordHandler {
  private credentials: WalletCredentialsService
  private security?: SecurityService

  constructor(credentials: WalletCredentialsService, security?: SecurityService) {
    this.credentials = credentials
    this.security = security
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, password: string): Promise<boolean> => {
    const valid = await this.credentials.verifyWalletPassword(walletId, password)
    if (valid) {
      this.security?.openSession(walletId)
    }
    return valid
  }
}
