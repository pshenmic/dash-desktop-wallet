import {IpcMainInvokeEvent} from 'electron/utility'
import {NetworkNameSchema} from '../preferences/network'
import {PlatformWorkerService} from '../services/platform/PlatformWorkerService'
import type {DapiNodeStatus} from '../types/Dapi'
import type {GeoIPLookup} from '../types/GeoIP'

export class GetActiveDapiUrlsHandler {
  private platformWorkerService: PlatformWorkerService
  private geoIP: GeoIPLookup

  constructor(platformWorkerService: PlatformWorkerService, geoIP: GeoIPLookup) {
    this.platformWorkerService = platformWorkerService
    this.geoIP = geoIP
  }

  handle = async (_event: IpcMainInvokeEvent, network: unknown): Promise<DapiNodeStatus[]> => {
    const parsed = NetworkNameSchema.safeParse(network)
    if (!parsed.success) {
      throw new Error(`getActiveDapiUrls: expected 'mainnet' or 'testnet', got ${JSON.stringify(network)}`)
    }

    const nodes = await this.platformWorkerService.request('activeDapiUrls', parsed.data, {})
    return nodes.map(node => ({...node, countryCode: this.geoIP.countryCode(node.dapiUrl)}))
  }
}
