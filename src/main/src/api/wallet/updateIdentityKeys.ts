import { IpcMainInvokeEvent } from 'electron/utility'
import { MAX_KEYS_PER_TRANSITION, MAX_KEYS_TO_DISABLE } from '../../constants/credits'
import { IdentityService } from '../../services/platform/IdentityService'
import { IdentityKeysUpdate } from '../../types/IdentityKeys'

export class UpdateIdentityKeysHandler {
  private identities: IdentityService

  constructor(identities: IdentityService) {
    this.identities = identities
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identifier: string,
    update: IdentityKeysUpdate,
    password: string,
  ): Promise<string> => {
    const {add, disable} = update
    if (add.length === 0 && disable.length === 0) {
      throw new Error('Choose a key to add or disable')
    }
    if (add.length > MAX_KEYS_PER_TRANSITION) {
      throw new Error(`Add at most ${MAX_KEYS_PER_TRANSITION} keys at a time`)
    }
    if (disable.length > MAX_KEYS_TO_DISABLE) {
      throw new Error(`Disable at most ${MAX_KEYS_TO_DISABLE} keys at a time`)
    }
    if (new Set(disable).size !== disable.length) {
      throw new Error('A key is listed twice')
    }
    return this.identities.updateIdentityKeys(walletId, identifier, update, password)
  }
}
