import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { CoreDiscoveryService } from '../../services/core/CoreDiscoveryService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletConnectService } from '../../services/platform/WalletConnectService'
import {Logger} from '../../utils/logger'

const log = new Logger('discovery')

export class SelectWallet {
  constructor(
    private readonly walletService: WalletService,
    private readonly discovery: CoreDiscoveryService,
    private readonly masternodes: MasternodeService,
    private readonly walletConnect: WalletConnectService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.walletService.setSelectedWallet(walletId)
    void this.walletConnect.handleWalletSwitch(walletId).catch(err =>
      log.error('walletconnect teardown on wallet select failed:', err))

    void this.rediscover(walletId)
  }

  private async rediscover(walletId: string): Promise<void> {
    try {
      await this.discovery.discoverCoreAddresses(walletId)
    } catch (err) {
      log.error('address discovery on wallet select failed:', err)
    }
    try {
      await this.masternodes.rediscover(walletId)
    } catch (err) {
      log.error('masternode discovery on wallet select failed:', err)
    }
  }
}
