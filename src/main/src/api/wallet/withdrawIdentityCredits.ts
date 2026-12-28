import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformSendResult } from '../../types/PlatformSendResult'

export class WithdrawIdentityCreditsHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    toCoreAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Withdrawal amount must be greater than zero')
    }
    return this.platformTransferService.withdrawIdentityToCore(
      walletId,
      identityId,
      toCoreAddress,
      amountCredits,
      password,
    )
  }
}
