import { IpcMainInvokeEvent } from 'electron/utility'
import { Preferences } from '../../preferences'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { IdentityService } from '../../services/platform/IdentityService'
import { WalletService } from '../../services/wallet/WalletService'
import { WalletBalance } from '../../types/WalletBalance'

export class GetWalletBalance {
  constructor(
    private readonly walletService: WalletService,
    private readonly identities: IdentityService,
    private readonly discovery: CoreDiscoveryProcess,
    private readonly preferences: Preferences,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<WalletBalance> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    // rpc reads come from Dashscan keyed on the discovered addresses, so the
    // address window must be current before reading.
    if (this.preferences.general.connectionType === 'rpc') {
      await this.discovery.ensureXpubAddressWindow(walletId)
    }
    const [dash, credits] = await Promise.all([
      this.walletService.getCoreBalance(walletId),
      this.identities.totalCredits(walletId, wallet.network),
    ])
    return {
      dash: {amount: dash, usdAmount: '0.0'},
      credits: {amount: credits, usdAmount: '0.0'},
    }
  }
}
