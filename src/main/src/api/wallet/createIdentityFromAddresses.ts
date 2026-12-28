import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { IdentityCreateResult } from '../../types/IdentityCreateResult'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { MIN_IDENTITY_FUNDING_CREDITS } from '../../constants/credits'

export class CreateIdentityFromAddressesHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    source: PlatformSpendSource | null,
    amountCredits: bigint,
    password: string,
  ): Promise<IdentityCreateResult> => {
    if (amountCredits < MIN_IDENTITY_FUNDING_CREDITS) {
      throw new Error(`Minimum identity funding is ${MIN_IDENTITY_FUNDING_CREDITS.toString()} credits`)
    }
    return this.platformTransferService.createIdentityFromAddresses(walletId, source, amountCredits, password)
  }
}
