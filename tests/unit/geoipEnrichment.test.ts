import {describe, expect, it, vi} from 'vitest'
import type {IpcMainInvokeEvent} from 'electron/utility'
import {GetActiveDapiUrlsHandler} from '../../src/main/src/api/getActiveDapiUrls'
import {GetConnectedPeersHandler} from '../../src/main/src/api/getConnectedPeers'
import {GetGeoInfoHandler} from '../../src/main/src/api/getGeoInfo'
import type {PlatformWorkerService} from '../../src/main/src/services/platform/PlatformWorkerService'
import type {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import type {GeoIPLookup} from '../../src/main/src/types/GeoIP'

vi.mock('electron', () => ({
  net: {fetch: vi.fn()},
  utilityProcess: {fork: vi.fn()},
}))

const EVENT = {} as IpcMainInvokeEvent

const geoIP: GeoIPLookup = {
  countryCode: address => {
    if (address?.includes('1.2.3.4')) return 'US'
    if (address?.includes('5.6.7.8')) return 'DE'
    return null
  },
}

describe('GeoIP enrichment handlers', () => {
  it('adds a country to connected peers', async () => {
    const sync = {
      getConnectedPeers: async () => [
        {pool: 'lock-pool', host: '1.2.3.4', port: 9999, userAgent: null, pingMs: 12},
        {pool: 'bulk-pool', host: 'example.org', port: 9999, userAgent: null, pingMs: null},
      ],
    } as unknown as WalletSyncService

    expect(await new GetConnectedPeersHandler(sync, geoIP).handle(EVENT)).toEqual([
      {pool: 'lock-pool', host: '1.2.3.4', port: 9999, userAgent: null, pingMs: 12, countryCode: 'US'},
      {pool: 'bulk-pool', host: 'example.org', port: 9999, userAgent: null, pingMs: null, countryCode: null},
    ])
  })

  it('adds a country to active Platform nodes', async () => {
    const platform = {
      request: async () => [{
        dapiUrl: 'https://5.6.7.8:1443',
        proTxHash: 'p',
        pingMs: 10,
        driveVersion: '2.0.0',
        blockHeight: 1n,
        error: null,
      }],
    } as unknown as PlatformWorkerService

    expect(await new GetActiveDapiUrlsHandler(platform, geoIP).handle(EVENT, 'testnet')).toEqual([{
      dapiUrl: 'https://5.6.7.8:1443',
      proTxHash: 'p',
      pingMs: 10,
      driveVersion: '2.0.0',
      blockHeight: 1n,
      error: null,
      countryCode: 'DE',
    }])
  })

  it('resolves a batch of arbitrary addresses and URLs', async () => {
    const result = await new GetGeoInfoHandler(geoIP).handle(EVENT, [
      '1.2.3.4:19999',
      '[5.6.7.8]:19999',
      'example.org',
    ])

    expect(result).toEqual({
      '1.2.3.4:19999': 'US',
      '[5.6.7.8]:19999': 'DE',
      'example.org': null,
    })
  })

  it('rejects a malformed lookup batch', async () => {
    await expect(new GetGeoInfoHandler(geoIP).handle(EVENT, '1.2.3.4'))
      .rejects.toThrow('getGeoInfo: expected an array of addresses')
    await expect(new GetGeoInfoHandler(geoIP).handle(EVENT, ['1.2.3.4', 5]))
      .rejects.toThrow('getGeoInfo: expected an array of addresses')
  })
})
