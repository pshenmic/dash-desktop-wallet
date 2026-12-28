import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { requireRecipients } from '../../utils/platformTransfer'

export class SendIdentityCreditsHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    toAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    const recipients = [{address: toAddress, amountCredits}]
    requireRecipients(recipients)
    return this.platformTransferService.sendIdentityCreditsToAddresses(
      walletId,
      identityId,
      recipients,
      password,
    )
  }
}
