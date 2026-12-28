import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { IdentityPrivateKey } from '../../types/IdentityKeys'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class GetIdentityPrivateKeysHandler {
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

  handle = async (_event: IpcMainInvokeEvent, walletId: string, identifier: string, password: string): Promise<IdentityPrivateKey[]> => {
    const {network, identityIndex} = await this.identities.prepareIdentity(walletId, identifier)
    log.info(`${identifier}: revealing its private keys`)
    return this.walletService.withUnlockedWallet(walletId, password, async ({seed}) => {
      const {keys} = await this.platformWorkerService.request('identityPrivateKeys', network, {
        seed, identifier, identityIndex,
      })
      return keys
    })
  }
}
