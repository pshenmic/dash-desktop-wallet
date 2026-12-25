import {beforeEach, describe, expect, it, vi} from 'vitest'
import type {AddressDAO} from '../../src/main/src/database/AddressDAO'
import type {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import type {WalletDAO} from '../../src/main/src/database/WalletDAO'
import type {DashscanDeployment, DashscanMasternode, DashscanTransaction, DashscanVOut} from '../../src/main/src/types/Dashscan'
import type {GeoIPLookup} from '../../src/main/src/types/GeoIP'
import {dashscanEvonodeDapiUrls, dashscanV24Active} from '../../src/main/src/utils/masternodes'

const mocks = vi.hoisted(() => ({fetch: vi.fn()}))

vi.mock('electron', () => ({net: {fetch: mocks.fetch}}))

const {DashscanWalletProvider} = await import('../../src/main/src/providers/DashscanWalletProvider')

const row: DashscanMasternode = {
  proTxHash: 'p', address: '1.2.3.4:19999', payee: 'ypayee1, ypayee2', status: 'ENABLED', type: 'Regular',
  posPenaltyScore: 0, lastPaidTime: '1970-01-01T00:00:00.000Z', lastPaidBlock: 0,
  ownerAddress: ['yowner1', 'yowner2'], votingAddress: 'yvoting', collateralAddress: 'ycollateral',
  pubKeyOperator: 'A73D', outpoint: `${'ab'.repeat(32)}-3`,
  platformNodeId: null, platformP2PPort: null, platformHTTPPort: null,
  shares: [
    {ownerAddress: 'yowner1', amountDuffs: 20000000000, refundAddress: 'yrefund1', rewardAddress: 'yreward1'},
    {ownerAddress: 'yowner2', amountDuffs: 30000000000, refundAddress: 'yrefund2', rewardAddress: 'yreward2'},
  ],
}

const provider = (geoIP?: GeoIPLookup): InstanceType<typeof DashscanWalletProvider> =>
  new DashscanWalletProvider('testnet', 'w1',
    {getAddressesByWalletId: async () => ({receiving: [], change: [], dashPay: []})} as unknown as AddressDAO,
    {getWalletById: async () => ({coreXpub: 'xpub'})} as unknown as WalletDAO,
    {} as TransactionDAO, geoIP)

const response = (body: unknown): Response => ({ok: true, status: 200, json: async () => body} as Response)

const answer = (resultSet: unknown[]): void => {
  mocks.fetch.mockResolvedValueOnce(response({resultSet, pagination: {page: 1, limit: 100, total: resultSet.length}}))
}

const TIMESTAMP = '2026-01-02T03:04:05.000Z'
const TIME = Math.floor(Date.parse(TIMESTAMP) / 1000)

const vout = (
  number: number,
  value: number | string | null,
  address: string | null = null,
  scriptPubKeyType = 'pubkeyhash',
): DashscanVOut => ({
  number, value, address, addresses: address == null ? null : [address], scriptPubKeyType,
}) as DashscanVOut

const scanTx = (hash: string, fields: Partial<DashscanTransaction> = {}): DashscanTransaction => ({
  hash, type: 'COINBASE', timestamp: TIMESTAMP, ...fields,
}) as DashscanTransaction

describe('Dashscan masternode list', () => {
  beforeEach(() => { mocks.fetch.mockReset() })

  it('queries the owner filter and maps the share table', async () => {
    answer([row])

    const found = await provider().getMasternodes('owner', ['yowner2'])

    expect(String(mocks.fetch.mock.calls[0][0])).toMatch(/\/masternodes\?owner_address=yowner2$/)
    expect(found.map(({proTxHash, isShared, ownerAddress}) => [proTxHash, isShared, ownerAddress]))
      .toEqual([['p', true, null]])
    expect(found[0].shares).toEqual([
      {ownerAddress: 'yowner1', amountDuffs: 20000000000n},
      {ownerAddress: 'yowner2', amountDuffs: 30000000000n},
    ])
  })

  it('falls back to local GeoIP when the indexer omits a country', async () => {
    answer([{...row, geoIpInfo: null}, {...row, proTxHash: 'q', geoIpInfo: {countryCode: 'FR'}}])
    const found = await provider({
      countryCode: address => address?.startsWith('1.2.3.4') ? 'DE' : null,
    }).getMasternodes('owner', ['yowner2'])

    expect(found.map(({countryCode}) => countryCode)).toEqual(['DE', 'FR'])
  })

  it('matches a comma-joined owner list before the share table is indexed', async () => {
    answer([{...row, shares: null, ownerAddress: 'yowner1, yowner2'}])

    const found = await provider().getMasternodes('owner', ['yowner2'])

    expect(found.map(({proTxHash, isShared, shares}) => [proTxHash, isShared, shares])).toEqual([
      ['p', true, [
        {ownerAddress: 'yowner1', amountDuffs: 0n},
        {ownerAddress: 'yowner2', amountDuffs: 0n},
      ]],
    ])
  })

  it('reads network counts, block pace and latest reward for statistics', async () => {
    mocks.fetch.mockImplementation(async (url: unknown) => {
      const text = String(url)
      if (text.endsWith('/masternodes/stats')) {
        return response({total: 3008, regular: 2642, evo: 366, regularEnabled: 1779, evoEnabled: 357})
      }
      if (text.endsWith('/chain/stats')) {
        return response({latestHeight: 2593653, blockTime: 156105})
      }
      return response({height: 2593653, masternode: 123548343, platform: 46231323})
    })

    expect(await provider().getMasternodeSnapshot()).toEqual({
      total: 3008, regular: 2642, evo: 366, regularEnabled: 1779, evoEnabled: 357,
      blockTimeMs: 156105,
      masternodeRewardDuffs: 123548343n,
      platformRewardDuffs: 46231323n,
    })
    expect(mocks.fetch.mock.calls.map(([url]) => String(url))).toEqual([
      'https://testnet.dashscan.pshenmic.dev/masternodes/stats',
      'https://testnet.dashscan.pshenmic.dev/chain/stats',
      'https://testnet.dashscan.pshenmic.dev/blocks/2593653/reward',
    ])
  })

  it('answers platform ids from the current list and the ProRegTx transaction history', async () => {
    mocks.fetch.mockImplementation(async (url: unknown) => {
      const text = String(url)
      if (text.includes('/masternodes')) {
        return response({
          resultSet: [{...row, type: 'Evo', platformNodeId: 'current'}],
          pagination: {page: 1, limit: 1, total: 1},
        })
      }
      if (text.includes('/xpub/transactions')) {
        return response({
          resultSet: [{
            ...row,
            hash: 'reg',
            type: 'PROVIDER_REGISTRATION',
            extraPayload: {platformNodeID: '9b856fb6777fd792ef13b18b3b86c53295dd6d5b'},
          }, {
            ...row,
            hash: 'upd',
            type: 'PROVIDER_UPDATE_SERVICE',
            extraPayload: {platformNodeID: '302f2615e6955cce8ed3cff81e8011bfd3a2991f'},
          }],
          pagination: {nextCursor: null},
        })
      }
      return response({resultSet: [], pagination: {nextCursor: null}})
    })

    const found = await provider().getRegisteredPlatformNodeIds()

    expect([...found].sort()).toEqual([
      '302f2615e6955cce8ed3cff81e8011bfd3a2991f',
      '9b856fb6777fd792ef13b18b3b86c53295dd6d5b',
      'current',
    ])
  })

  it('maps coinbase payouts and matching provider transactions for one node', async () => {
    const hash = 'ab'.repeat(32)
    const other = 'cd'.repeat(32)
    answer([
      scanTx(hash, {type: 'PROVIDER_REGISTRATION', blockHeight: 5}),
      scanTx('u1', {type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 6, extraPayload: {proTxHash: hash.toUpperCase()}}),
      scanTx('u2', {type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 7, extraPayload: {proTxHash: other}}),
      scanTx('u3', {type: 'PROVIDER_UPDATE_REGISTRAR', blockHeight: 8, extraPayload: {proTxHash: hash}}),
      scanTx('u4', {type: 'ASSET_LOCK', blockHeight: 9}),
      scanTx('p1', {
        blockHeight: 10,
        vOut: [
          vout(0, null, null, 'nulldata'),
          vout(1, 250_000_000, 'ypayee'),
          vout(2, '12345678', 'yshare'),
          vout(3, 100_000, 'yminer'),
        ],
      }),
      scanTx('p2', {blockHeight: 11, vOut: [vout(0, 100_000, 'yminer')]}),
    ])

    const history = await provider().getMasternodeHistory(hash.toUpperCase(), 'ypayee, yshare')

    expect(history).toEqual({
      proTxHash: hash,
      payouts: [{txid: 'p1', blockHeight: 10, time: TIME, amountDuffs: 262_345_678n}],
      providerTransactions: [
        {txid: hash, type: 'PROVIDER_REGISTRATION', blockHeight: 5, time: TIME},
        {txid: 'u1', type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 6, time: TIME},
        {txid: 'u3', type: 'PROVIDER_UPDATE_REGISTRAR', blockHeight: 8, time: TIME},
      ],
    })
    expect(String(mocks.fetch.mock.calls[0][0])).toBe(
      `https://testnet.dashscan.pshenmic.dev/masternode/${hash}/transactions?page=1&limit=100&order=desc`,
    )
  })

  it('walks result pages until one is shorter than the limit', async () => {
    mocks.fetch.mockImplementation(async (url: unknown) => {
      const page = Number(new URL(String(url)).searchParams.get('page'))
      const resultSet = page === 1
        ? Array.from({length: 100}, (_, index) => scanTx(`f${index}`, {type: 'CLASSIC'}))
        : [scanTx('p2', {blockHeight: 20, vOut: [vout(0, 500, 'ypayee')]})]
      return response({resultSet, pagination: {page, limit: 100, total: 101}})
    })

    const history = await provider().getMasternodeHistory('ab'.repeat(32), 'ypayee')

    expect(history!.payouts).toEqual([{txid: 'p2', blockHeight: 20, time: TIME, amountDuffs: 500n}])
    expect(mocks.fetch.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('page'))).toEqual(['1', '2'])
  })

  it('caps a busy node history at the newest three pages', async () => {
    mocks.fetch.mockImplementation(async (url: unknown) => {
      const page = Number(new URL(String(url)).searchParams.get('page'))
      return response({
        resultSet: Array.from({length: 100}, (_, index) => scanTx(`f${page}-${index}`, {type: 'CLASSIC'})),
        pagination: {page, limit: 100, total: 474_025},
      })
    })

    const history = await provider().getMasternodeHistory('ab'.repeat(32), 'ypayee')

    expect(history.payouts).toEqual([])
    expect(mocks.fetch.mock.calls.map(([url]) => new URL(String(url)).searchParams.get('page'))).toEqual(['1', '2', '3'])
  })
})

describe('dashscanEvonodeDapiUrls', () => {
  const evo = (overrides: Partial<DashscanMasternode> = {}): DashscanMasternode => ({
    ...row, type: 'Evo', platformHTTPPort: 443, platformNodeId: 'cd'.repeat(20), ...overrides,
  })

  it('builds a URL from an enabled evonode platform port', () => {
    expect(dashscanEvonodeDapiUrls([evo()])).toEqual(['https://1.2.3.4:443'])
  })

  it('skips regular, banned and portless nodes, and dedupes', () => {
    expect(dashscanEvonodeDapiUrls([
      evo({type: 'Regular'}),
      evo({status: 'POSE_BANNED'}),
      evo({platformHTTPPort: null}),
      evo({address: '[::]:0'}),
      evo(),
      evo(),
    ])).toEqual(['https://1.2.3.4:443'])
  })

  it('unwraps a bracketed IPv6 host', () => {
    expect(dashscanEvonodeDapiUrls([evo({address: '[2001:db8::1]:19999'})]))
      .toEqual(['https://[2001:db8::1]:443'])
  })
})

describe('dashscanV24Active', () => {
  const deployment = (overrides: Partial<DashscanDeployment> = {}): DashscanDeployment => ({
    id: 'v24', active: null, status: 'active', ...overrides,
  })

  it('reads the activation flag or the bip9 status', () => {
    expect(dashscanV24Active([deployment({active: true})])).toBe(true)
    expect(dashscanV24Active([deployment({active: false, status: 'defined'})])).toBe(false)
    expect(dashscanV24Active([deployment({status: 'active'})])).toBe(true)
    expect(dashscanV24Active([deployment({id: 'v20', active: true})])).toBe(false)
  })
})
