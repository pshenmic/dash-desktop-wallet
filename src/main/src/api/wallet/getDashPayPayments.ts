import { IpcMainInvokeEvent } from 'electron/utility'
import { Preferences } from '../../preferences'
import { CoreDiscoveryService } from '../../services/core/CoreDiscoveryService'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { WalletService } from '../../services/wallet/WalletService'
import { DashPayDirection, DashPayPayment } from '../../types/DashPay'
import { dashPayPayments } from '../../utils/dashPayContacts'

export class GetDashPayPaymentsHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly discovery: CoreDiscoveryProcess,
    private readonly chains: CoreDiscoveryService,
    private readonly preferences: Preferences,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, identifier: string, contactId: string): Promise<DashPayPayment[]> => {
    // rpc reads come from Dashscan keyed on the discovered addresses, so the
    // address window must be current before reading.
    if (this.preferences.general.connectionType === 'rpc') {
      await this.discovery.ensureXpubAddressWindow(walletId)
    }
    const core = await this.walletService.getCoreTransactions(walletId)

    const addresses = (direction: DashPayDirection): Set<string> =>
      new Set(this.chains.dashPayChain(walletId, identifier, contactId, direction).map(({address}) => address))
    return dashPayPayments(core, addresses('receiving'), addresses('external'))
  }
}
