import type { IpcMainInvokeEvent } from 'electron'
import type { SecurityService } from '../../services/app/SecurityService'
import type { SessionSpendAuthorization, SessionSpendPurpose } from '../../types/Security'

export class CheckSessionSpendAuthorizationHandler {
  constructor(private readonly securityService: SecurityService) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    amountDuffs: bigint,
    purpose?: SessionSpendPurpose,
    consume?: boolean,
  ): Promise<SessionSpendAuthorization> => {
    return this.securityService.checkSessionSpendAuthorization(walletId, amountDuffs, purpose, consume)
  }
}
