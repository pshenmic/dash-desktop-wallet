import {IpcMainInvokeEvent} from 'electron/utility'
import {MessageSigningService} from '../../services/core/MessageSigningService'

export class SignMessageHandler {
  private messageSigningService: MessageSigningService

  constructor(messageSigningService: MessageSigningService) {
    this.messageSigningService = messageSigningService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    address: string,
    message: string,
    password: string,
  ): Promise<string> => {
    return this.messageSigningService.signMessage(walletId, address, message, password)
  }
}
