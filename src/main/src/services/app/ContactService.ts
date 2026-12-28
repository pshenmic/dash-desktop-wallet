import {ContactDAO} from '../../database/ContactDAO'
import {Contact} from '../../types/Contact'
import {Network} from '../../types/Network'

export class ContactService {
  private contactDAO: ContactDAO

  constructor(contactDAO: ContactDAO) {
    this.contactDAO = contactDAO
  }

  async getContacts(network?: Network): Promise<Contact[]> {
    return this.contactDAO.getContacts(network)
  }

  async addContact(label: string, address: string, network: Network): Promise<void> {
    await this.contactDAO.insertContact(label, address, network, Date.now())
  }

  async deleteContact(id: number): Promise<void> {
    return this.contactDAO.deleteContact(id)
  }
}
