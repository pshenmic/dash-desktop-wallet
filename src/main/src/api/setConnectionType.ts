import {IpcMainInvokeEvent} from 'electron/utility'
import {ConnectionType} from "../preferences/general";
import {ApplicationService} from "../services/app/ApplicationService";
import {WalletService} from "../services/wallet/WalletService";
import {CoreDiscoveryService} from "../services/core/CoreDiscoveryService";
import {MasternodeService} from '../services/core/MasternodeService'
import {Logger} from '../utils/logger'

const log = new Logger('discovery')

export class SetConnectionTypeHandler {
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly walletService: WalletService,
    private readonly discovery: CoreDiscoveryService,
    private readonly masternodes: MasternodeService,
  ) {}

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
