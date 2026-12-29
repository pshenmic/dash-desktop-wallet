import { IpcMainInvokeEvent } from 'electron/utility'
import { IdentityService } from '../../services/platform/IdentityService'
import { UsernameListing } from '../../types/Username'

export class GetUsernamesForSaleHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<UsernameListing[]> => {
    return this.identities.getUsernamesForSale(walletId)
  }
}
