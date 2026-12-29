import {IpcMainInvokeEvent} from 'electron/utility'
import {ConnectionType} from "../preferences/general";
import {ApplicationService} from "../services/app/ApplicationService";
import {WalletService} from "../services/wallet/WalletService";
import {CoreDiscoveryProcess} from "../processes/CoreDiscoveryProcess";
import {WalletSyncService} from "../services/core/WalletSyncService";
import {MasternodeDiscoveryProcess} from '../processes/MasternodeDiscoveryProcess'
import {Logger} from '../utils/logger'

const log = new Logger('discovery')

export class SetConnectionTypeHandler {
  private applicationService: ApplicationService
  private walletService: WalletService
  private discovery: CoreDiscoveryProcess
  private masternodes: MasternodeDiscoveryProcess
  private walletSyncService?: WalletSyncService

  constructor(
    applicationService: ApplicationService,
    walletService: WalletService,
    discovery: CoreDiscoveryProcess,
    masternodes: MasternodeDiscoveryProcess,
    walletSyncService?: WalletSyncService,
  ) {
    this.applicationService = applicationService
    this.walletService = walletService
    this.discovery = discovery
    this.masternodes = masternodes
    this.walletSyncService = walletSyncService
  }

  handle = async (_event: IpcMainInvokeEvent, connectionType: ConnectionType): Promise<void> => {
    const preferences = this.applicationService.preferences
    const previous = preferences.general.connectionType

    await preferences.apply({
      ...preferences,
      general: {
        ...preferences.general,
        connectionType,
      }
    })

    if (previous !== connectionType) {
      await this.walletSyncService?.reloadConnectionType()
      const selected = await this.walletService.getSelectedWallet()
      if (selected != null) void this.rediscover(selected.walletId)
    }
  }

  private async rediscover(walletId: string): Promise<void> {
    try {
      await this.discovery.rediscoverCoreAddresses(walletId)
    } catch (err) {
      log.error('connection-type switch address discovery failed:', err)
    }
    try {
      await this.masternodes.rediscover(walletId)
    } catch (err) {
      log.error('connection-type switch masternode discovery failed:', err)
    }
  }
}
