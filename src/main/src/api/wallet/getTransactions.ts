import { IpcMainInvokeEvent } from 'electron/utility'
import { Preferences } from '../../preferences'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { PlatformHistoryService } from '../../services/platform/PlatformHistoryService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { WalletService } from '../../services/wallet/WalletService'
import { WalletHistory } from '../../types/WalletHistory'
import { mergePlatformTransactions } from '../../utils/platformExplorerTransactions'
import { shieldedTransactionAmount } from '../../utils/shieldedTransactionAmount'

export class GetTransactionsHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly platformHistory: PlatformHistoryService,
    private readonly shielded: ShieldedService,
    private readonly discovery: CoreDiscoveryProcess,
    private readonly preferences: Preferences,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<WalletHistory> => {
    // rpc reads come from Dashscan keyed on the discovered addresses, so the
    // address window must be current before reading.
    if (this.preferences.general.connectionType === 'rpc') {
      await this.discovery.ensureXpubAddressWindow(walletId)
    }
    const [core, platform, shielded] = await Promise.all([
      this.walletService.getCoreTransactions(walletId),
      this.platformHistory.getTransactions(walletId),
      this.shielded.getAddresses(walletId),
    ])
    const ours = shielded ?? []
    // Change is derived without a diversifier: the shielded address at index 0.
    const changeAddress = ours[0] ?? null

    return {
      core,
      // Stored one row per source, so the wallet's own net is the fold of them.
      platform: mergePlatformTransactions(platform)
        .map(transaction => shieldedTransactionAmount(transaction, new Set(ours), changeAddress)),
      platformFailed: this.platformHistory.lastRefreshFailed(walletId),
    }
  }
}
