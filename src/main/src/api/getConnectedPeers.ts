import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletSyncService} from '../services/core/WalletSyncService'
import type {GeoIPLookup} from '../types/GeoIP'
import type {ConnectedPeer} from '../types/Peer'

export class GetConnectedPeersHandler {
  private walletSyncService: WalletSyncService
  private geoIP: GeoIPLookup

  constructor(walletSyncService: WalletSyncService, geoIP: GeoIPLookup) {
    this.walletSyncService = walletSyncService
    this.geoIP = geoIP
  }

  handle = async (_event: IpcMainInvokeEvent): Promise<ConnectedPeer[]> =>
    (await this.walletSyncService.getConnectedPeers()).map(peer => ({
      ...peer,
      countryCode: this.geoIP.countryCode(peer.host),
    }))
}
