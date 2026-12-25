import {IpcMainInvokeEvent} from 'electron/utility'
import type {GeoIPCountries, GeoIPLookup} from '../types/GeoIP'

export class GetGeoInfoHandler {
  private geoIP: GeoIPLookup

  constructor(geoIP: GeoIPLookup) {
    this.geoIP = geoIP
  }

  handle = async (_event: IpcMainInvokeEvent, addresses: unknown): Promise<GeoIPCountries> => {
    if (!Array.isArray(addresses) || addresses.some(address => typeof address !== 'string')) {
      throw new Error('getGeoInfo: expected an array of addresses')
    }

    return Object.fromEntries(addresses.map(address => [address, this.geoIP.countryCode(address)]))
  }
}
