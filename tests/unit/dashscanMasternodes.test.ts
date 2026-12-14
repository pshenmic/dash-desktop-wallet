import {beforeEach, describe, expect, it, vi} from 'vitest'
import type {AddressDAO} from '../../src/main/src/database/AddressDAO'
import type {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import type {WalletDAO} from '../../src/main/src/database/WalletDAO'
import type {DashscanDeployment, DashscanMasternode} from '../../src/main/src/types/Dashscan'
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

const provider = (): InstanceType<typeof DashscanWalletProvider> =>
  new DashscanWalletProvider('testnet', 'w1',
    {getAddressesByWalletId: async () => ({receiving: [], change: [], dashPay: []})} as unknown as AddressDAO,
    {getWalletById: async () => ({coreXpub: 'xpub'})} as unknown as WalletDAO,
    {} as TransactionDAO)

const response = (body: unknown): Response => ({ok: true, status: 200, json: async () => body} as Response)

const answer = (resultSet: DashscanMasternode[]): void => {
  mocks.fetch.mockResolvedValueOnce(response({resultSet, pagination: {page: 1, limit: 100, total: resultSet.length}}))
}

describe('Dashscan masternode list', () => {
  beforeEach(() => mocks.fetch.mockReset())

  // The API matches owner_address against share owners; the wallet only has to
  // read the shares it gets back.
  it('searches share owners and maps the share table', async () => {
    answer([row])

    const found = await provider().getMasternodes('owner', ['yowner2'])

    expect(String(mocks.fetch.mock.calls[0][0])).toContain('owner_address=yowner2')
    expect(found.map(({proTxHash, isShared, ownerAddress}) => [proTxHash, isShared, ownerAddress]))
      .toEqual([['p', true, null]])
    expect(found[0].shares).toEqual([
      {ownerAddress: 'yowner1', amountDuffs: 20000000000n},
      {ownerAddress: 'yowner2', amountDuffs: 30000000000n},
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
