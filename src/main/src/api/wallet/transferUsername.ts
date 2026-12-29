import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'

export class TransferUsernameHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    label: string,
    recipient: string,
    password: string,
  ): Promise<void> => {
    return this.identities.transferUsername(walletId, identifier, label, recipient, password)
  }
}
