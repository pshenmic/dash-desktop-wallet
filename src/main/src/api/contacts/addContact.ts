import { IpcMainInvokeEvent } from 'electron/utility'
import { ContactService } from '../../services/app/ContactService'
import { Network } from '../../types/Network'

export class AddContactHandler {
  private contactService: ContactService

  constructor(contactService: ContactService) {
    this.contactService = contactService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    label: string,
    address: string,
    network: Network,
  ): Promise<void> => {
    if (typeof label !== 'string' || label.trim().length === 0) {
      throw new Error('Label is required')
    }
    if (typeof address !== 'string' || address.trim().length === 0) {
      throw new Error('Address is required')
    }
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network')
    }

    return this.contactService.addContact(label.trim(), address.trim(), network)
  }
}
