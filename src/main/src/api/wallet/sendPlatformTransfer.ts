import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { Recipient } from '../../../platform/types/messages'
import { requireRecipients } from '../../utils/platformTransfer'

export class SendPlatformTransferHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    source: PlatformSpendSource | null,
    recipients: Recipient[],
    password: string,
  ): Promise<PlatformSendResult> => {
    requireRecipients(recipients)
    return this.platformTransferService.sendPlatformTransfer(walletId, source, recipients, password)
  }
}
