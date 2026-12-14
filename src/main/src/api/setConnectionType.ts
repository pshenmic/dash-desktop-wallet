import {IpcMainInvokeEvent} from 'electron/utility'
import {ConnectionType} from "../preferences/general";
import {ApplicationService} from "../services/app/ApplicationService";
import {WalletService} from "../services/wallet/WalletService";
import {CoreDiscoveryService} from "../services/core/CoreDiscoveryService";
import {WalletSyncService} from "../services/core/WalletSyncService";
import {Logger} from '../utils/logger'

const log = new Logger('discovery')

export class SetConnectionTypeHandler {
  private applicationService: ApplicationService
  private walletService: WalletService
  private discovery: CoreDiscoveryService
  private walletSyncService?: WalletSyncService

  constructor(
    applicationService: ApplicationService,
    walletService: WalletService,
    discovery: CoreDiscoveryService,
    walletSyncService?: WalletSyncService,
  ) {
    this.applicationService = applicationService
    this.walletService = walletService
    this.discovery = discovery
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
      if (selected != null) {
        this.discovery.rediscoverCoreAddresses(selected.walletId).catch(err =>
          log.error('connection-type switch address discovery failed:', err))
      }
    }
  }
}
