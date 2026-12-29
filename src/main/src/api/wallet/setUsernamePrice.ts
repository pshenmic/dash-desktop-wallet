import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'

export class SetUsernamePriceHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    label: string,
    price: bigint,
    password: string,
  ): Promise<void> => {
    return this.identities.setUsernamePrice(walletId, identifier, label, price, password)
  }
}
