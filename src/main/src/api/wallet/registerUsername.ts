import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { Username } from '../../types/Username'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class RegisterUsernameHandler {
  private identities: IdentityService
  private walletService: WalletService
  private platformWorkerService: PlatformWorkerService

  constructor(
    identities: IdentityService,
    walletService: WalletService,
    platformWorkerService: PlatformWorkerService,
  ) {
    this.identities = identities
    this.walletService = walletService
    this.platformWorkerService = platformWorkerService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    label: string,
    password: string,
  ): Promise<Username> => {
    const {network, identityIndex} = await this.identities.prepareIdentity(walletId, identifier)
    log.info(`${label}: registering for ${identifier}`)
    const check = await this.walletService.withUnlockedWallet(walletId, password, ({seed}) =>
      this.platformWorkerService.request('usernameRegister', network, {seed, identifier, identityIndex, label}))
    return this.identities.recordRegisteredUsername(walletId, identifier, label, check)
  }
}
