import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'

export class DelistUsernameHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    label: string,
    password: string,
  ): Promise<void> => {
    return this.identities.delistUsername(walletId, identifier, label, password)
  }
}
