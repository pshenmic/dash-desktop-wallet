import { IpcMainInvokeEvent } from 'electron/utility'
import { MAX_KEYS_PER_TRANSITION, MAX_KEYS_TO_DISABLE } from '../../constants/credits'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { IdentityKeysUpdate } from '../../types/IdentityKeys'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class UpdateIdentityKeysHandler {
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
    update: IdentityKeysUpdate,
    password: string,
  ): Promise<string> => {
    const {add, disable} = update
    if (add.length === 0 && disable.length === 0) {
      throw new Error('Choose a key to add or disable')
    }
    if (add.length > MAX_KEYS_PER_TRANSITION) {
      throw new Error(`Add at most ${MAX_KEYS_PER_TRANSITION} keys at a time`)
    }
    if (disable.length > MAX_KEYS_TO_DISABLE) {
      throw new Error(`Disable at most ${MAX_KEYS_TO_DISABLE} keys at a time`)
    }
    if (new Set(disable).size !== disable.length) {
      throw new Error('A key is listed twice')
    }
    const {network, identityIndex} = await this.identities.prepareIdentity(walletId, identifier)
    log.info(`${identifier}: adding ${add.map(key => `${key.purpose} ${key.securityLevel}`).join(', ') || 'no keys'}, disabling ${disable.join(', ') || 'none'}`)
    const {stHash} = await this.walletService.withUnlockedWallet(walletId, password, ({seed}) =>
      this.platformWorkerService.request('identityUpdateKeys', network, {
        seed, identifier, identityIndex, add, disable,
      }))
    log.info(`${identifier}: keys updated in ${stHash}`)
    return stHash
  }
}
