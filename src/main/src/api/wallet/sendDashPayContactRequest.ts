import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { DashPayContact } from '../../types/DashPay'

export class SendDashPayContactRequestHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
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
    return this.identities.sendDashPayContactRequest(walletId, identifier, recipient, password)
  }
}
