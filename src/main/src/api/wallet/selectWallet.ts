import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import {Logger} from '../../utils/logger'

const log = new Logger('discovery')
const locks = new Logger('locks')

export class SelectWallet {
  private walletService: WalletService
  private discovery: CoreDiscoveryProcess
  private masternodes: MasternodeDiscoveryProcess
  private walletSyncService: WalletSyncService
  private startWalletSession?: () => boolean

  constructor(
    walletService: WalletService,
    discovery: CoreDiscoveryProcess,
    masternodes: MasternodeDiscoveryProcess,
    walletSyncService: WalletSyncService,
    startWalletSession?: () => boolean,
  ) {
    this.walletService = walletService
    this.discovery = discovery
    this.masternodes = masternodes
    this.walletSyncService = walletSyncService
    this.startWalletSession = startWalletSession
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.walletService.setSelectedWallet(walletId)
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet != null) {
      await this.walletSyncService.startLockListen(wallet.network, walletId)
        .catch(err => locks.error('failed to start lock listener:', err))
    }

    // A newly started session runs discovery itself, after DashPay requests.
    if (this.startWalletSession?.() === true) return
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
