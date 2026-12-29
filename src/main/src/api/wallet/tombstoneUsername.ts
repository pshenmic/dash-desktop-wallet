import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class TombstoneUsernameHandler {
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
  ): Promise<void> => {
    const {network, identityIndex} = await this.identities.prepareIdentity(walletId, identifier)
    log.info(`${label}: tombstoning for ${identifier}`)
    await this.walletService.withUnlockedWallet(walletId, password, ({seed}) =>
      this.platformWorkerService.request('usernameTombstone', network, {seed, identifier, identityIndex, label}))
    this.identities.forgetUsername(walletId, identifier, label)
  }
}
