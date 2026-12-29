import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { Logger } from '../../utils/logger'

const log = new Logger('identities')

export class TransferUsernameHandler {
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
    recipient: string,
    password: string,
  ): Promise<void> => {
    const {network, identityIndex, recipientIdentifier} = await this.identities.prepareUsernameTransfer(
      walletId, identifier, recipient,
    )
    log.info(`${label}: transferring from ${identifier} to ${recipient}`)
    const check = await this.walletService.withUnlockedWallet(walletId, password, ({seed}) =>
      this.platformWorkerService.request('usernameTransfer', network, {
        seed, identifier, identityIndex, label, recipient,
      }))
    await this.identities.recordTransferredUsername(
      walletId, identifier, label, recipient, recipientIdentifier, check,
    )
  }
}
