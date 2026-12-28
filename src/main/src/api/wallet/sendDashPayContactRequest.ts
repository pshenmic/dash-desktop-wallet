import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { DashPayContact } from '../../types/DashPay'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class SendDashPayContactRequestHandler {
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
    recipient: string,
    password: string,
  ): Promise<DashPayContact[]> => {
    if (recipient === identifier) {
      throw new Error('An identity cannot send a contact request to itself')
    }
    const {network, identityIndex} = await this.identities.prepareIdentity(walletId, identifier)
    log.info(`contact request ${identifier} -> ${recipient}: sending`)
    await this.walletService.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const {stHash} = await this.platformWorkerService.request('dashPayContactRequestSend', network, {
        seed, identifier, identityIndex, recipient,
      })
      log.info(`contact request ${identifier} -> ${recipient}: sent ${stHash}`)

      // Our chain for them derives from this key; a wallet older than the column has none yet.
      await this.identities.recordDashPayXpub(walletId, wallet, seed)
      // Sent by now, so a failed refresh must not report the request as not sent.
      await this.identities.refreshDashPay(walletId).catch(err => log.warn(`contact request ${identifier} -> ${recipient}: not refreshed:`, err))
      // Accepting holds the seed anyway, so the key they sent us is decrypted now.
      await this.identities.decryptContactRequestKey(walletId, network, seed, identifier, recipient)
    })
    return this.identities.getDashPayContacts(walletId)
  }
}
