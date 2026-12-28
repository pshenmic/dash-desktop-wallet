import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformSendResult } from '../../types/PlatformSendResult'

export class TransferIdentityCreditsHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    fromIdentityId: string,
    toIdentityId: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Transfer amount must be greater than zero')
    }
    if (toIdentityId === fromIdentityId) {
      throw new Error('Recipient identity must be different from the source identity')
    }
    return this.platformTransferService.transferIdentityCredits(
      walletId,
      fromIdentityId,
      toIdentityId,
      amountCredits,
      password,
    )
  }
}
