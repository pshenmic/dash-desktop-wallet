import {IpcMainInvokeEvent} from 'electron/utility'
import {MasternodeService} from '../../services/core/MasternodeService'
import {WalletService} from '../../services/wallet/WalletService'
import {SharedRegistrationConsentResult} from '../../types/Masternode'

export class SignSharedMasternodeRegistrationConsentHandler {
  private masternodes: MasternodeService
  private walletService: WalletService

  constructor(masternodes: MasternodeService, walletService: WalletService) {
    this.masternodes = masternodes
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, txHex: string, password: string): Promise<SharedRegistrationConsentResult> => {
    const base = await this.masternodes.prepareSharedRegistrationConsent(walletId, txHex)
    const signatures = await this.walletService.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.masternodes.signSharedRegistrationConsent(walletId, base, seed))
    return this.masternodes.sharedRegistrationConsentResult(base, signatures)
  }
}
