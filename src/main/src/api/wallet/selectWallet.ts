import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { CoreDiscoveryService } from '../../services/core/CoreDiscoveryService'
import {Logger} from '../../utils/logger'

const log = new Logger('discovery')

export class SelectWallet {
  private walletService: WalletService
  private discovery: CoreDiscoveryService
  private startWalletSession?: () => boolean

  constructor(
    walletService: WalletService,
    discovery: CoreDiscoveryService,
    startWalletSession?: () => boolean,
  ) {
    this.walletService = walletService
    this.discovery = discovery
    this.startWalletSession = startWalletSession
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.walletService.setSelectedWallet(walletId)

    // A newly started session runs discovery itself, after DashPay requests.
    if (this.startWalletSession?.() === true) return
    this.discovery.discoverCoreAddresses(walletId).catch(err =>
      log.error('address discovery on wallet select failed:', err))
  }
}
