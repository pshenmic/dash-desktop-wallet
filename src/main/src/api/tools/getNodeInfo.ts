import {IpcMainInvokeEvent} from 'electron/utility'
import {NODE_INFO_DAPI_TIMEOUT_MS} from '../../constants/walletRepair'
import {WalletDAO} from '../../database/WalletDAO'
import {WalletRepairService} from '../../services/core/WalletRepairService'
import {PlatformWorkerService} from '../../services/platform/PlatformWorkerService'
import type {NodeInfo, NodeInfoPlatformSnapshot} from '../../types/WalletRepair'
import {requireWallet} from '../../utils/requireWallet'

export class GetNodeInfoHandler {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly walletRepairService: WalletRepairService,
    private readonly platformWorkerService: PlatformWorkerService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<NodeInfo> => {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const network = wallet.network
    const workerStatus = this.platformWorkerService.getStatus()
    const cachedUrls = this.platformWorkerService.getCachedEvonodeDapiUrls(network)

    let activeDapiUrls = cachedUrls
    try {
      const result = await Promise.race([
        this.platformWorkerService.request('activeDapiUrls', network, {}),
        new Promise<null>(resolve => setTimeout(() => resolve(null), NODE_INFO_DAPI_TIMEOUT_MS).unref?.()),
      ])
      if (result != null) {
        activeDapiUrls = result.map(entry => entry.dapiUrl)
      }
    } catch {
      activeDapiUrls = cachedUrls
    }

    const networkPoolState = workerStatus.networks[network].pool
    const platformStatus: NodeInfoPlatformSnapshot['platformStatus'] =
      networkPoolState === 'error'
        ? 'unavailable'
        : networkPoolState === 'ready' || activeDapiUrls.length > 0
          ? 'ready'
          : 'warming'

    const platform: NodeInfoPlatformSnapshot = {
      activeDapiUrls,
      platformQuorumCount: this.platformWorkerService.getQuorumKeyCount(network),
      platformStatus,
    }

    return this.walletRepairService.getNodeInfo(walletId, platform)
  }
}
