import { IpcMainInvokeEvent } from 'electron/utility'
import { Network } from '../../types/Network'
import { WalletService } from '../../services/wallet/WalletService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { IDENTITY_LOOKAHEAD, IDENTITY_SCAN_LIMIT } from '../../constants/addresses'
import { Logger } from '../../utils/logger'

const log = new Logger('wallet')
const locks = new Logger('locks')

export class CreateWalletHandler {
  private walletService: WalletService
  private shieldedService: ShieldedService
  private discovery: CoreDiscoveryProcess
  private walletSyncService: WalletSyncService
  private platformWorkerService: PlatformWorkerService

  constructor(
    walletService: WalletService,
    shieldedService: ShieldedService,
    discovery: CoreDiscoveryProcess,
    walletSyncService: WalletSyncService,
    platformWorkerService: PlatformWorkerService,
  ) {
    this.walletService = walletService
    this.shieldedService = shieldedService
    this.discovery = discovery
    this.walletSyncService = walletSyncService
    this.platformWorkerService = platformWorkerService
  }

  handle = async (_event: IpcMainInvokeEvent, seedphrase: string, network: Network, password: string): Promise<string> => {
    const wordCount = seedphrase.trim().split(/\s+/).length
    if (![12, 15, 18, 21, 24].includes(wordCount)) {
      throw new Error('Seedphrase must be 12, 15, 18, 21, or 24 words')
    }
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }

    const walletId = await this.walletService.createWallet(seedphrase, network, password)

    try {
      await this.discovery.discoverCoreAddresses(walletId)
    } catch (e) {
      log.error('core address discovery after wallet creation failed:', e)
    }

    // The scan waits on the masternode list the lock pool fetches, which a first
    // launch only starts here.
    await this.walletSyncService.startLockListen(network, walletId)
      .catch(err => locks.error('failed to start lock listener:', err))

    // The wallet and addresses are already persisted, so a scan that cannot
    // reach the worker must not abandon them — a retry would create a second
    // wallet for the same seed.
    try {
      const identities = await this.walletService.withUnlockedWallet(walletId, password, async ({seed}) => {
        const {identities} = await this.platformWorkerService.request('identityScan', network, {
          seed,
          startIndex: 0,
          gapLimit: IDENTITY_LOOKAHEAD,
          scanLimit: IDENTITY_SCAN_LIMIT,
        })
        return identities
      })
      await this.walletService.recordIdentities(walletId, network, identities)
    } catch (e) {
      log.error('identity discovery after wallet creation failed:', e)
    }

    // Derives and persists the shielded address list for the new wallet.
    await this.shieldedService.getAddresses(walletId, password)
    return walletId
  }
}
