import {IpcMainInvokeEvent} from 'electron/utility'
import {MessageSigningService} from '../../services/core/MessageSigningService'
import {VerifyMessageResult} from '../../types/MessageSigning'
import {Network} from '../../types/Network'

export class VerifyMessageHandler {
  private messageSigningService: MessageSigningService

  constructor(messageSigningService: MessageSigningService) {
    this.messageSigningService = messageSigningService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    address: string,
    message: string,
    signature: string,
    network: Network,
  ): Promise<VerifyMessageResult> => {
    return this.messageSigningService.verifyMessage(address, message, signature, network)
  }
}
