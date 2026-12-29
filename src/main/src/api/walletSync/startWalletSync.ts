import {IpcMainInvokeEvent} from 'electron/utility'
import {DASHPAY_START_ATTEMPTS} from '../../constants/addresses'
import {WalletSyncService} from '../../services/core/WalletSyncService'
import {IdentityService} from '../../services/platform/IdentityService'
import {CoreDiscoveryProcess} from '../../processes/CoreDiscoveryProcess'

export class StartWalletSyncHandler {
  constructor(
    private readonly identities: IdentityService,
    private readonly discovery: CoreDiscoveryProcess,
    private readonly walletSyncService: WalletSyncService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: unknown): Promise<void> => {
    if (typeof walletId !== 'string' || walletId === '') {
      throw new Error('startWalletSync: walletId is required')
    }
    await this.identities.tryRefreshDashPayRequests(walletId, DASHPAY_START_ATTEMPTS)
    await this.discovery.discoverCoreAddresses(walletId)
    await this.walletSyncService.startSync(walletId)
  }
}
