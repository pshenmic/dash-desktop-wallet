import {beforeEach, describe, expect, it} from 'vitest'
import type {Knex} from 'knex'
import {AppConnectDAO} from '../../src/main/src/database/AppConnectDAO'
import {DashPayNotificationDAO} from '../../src/main/src/database/DashPayNotificationDAO'
import {StashedLinkDAO} from '../../src/main/src/database/StashedLinkDAO'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {getKnex, migrateKnex} from '../../src/main/src/utils'

const WALLET = 'w-dashpay'
const OTHER = 'w-other'

describe('dashpay enhancements DAOs', () => {
  let knex: Knex
  let wallets: WalletDAO
  let notifications: DashPayNotificationDAO
  let apps: AppConnectDAO
  let links: StashedLinkDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    wallets = new WalletDAO(knex)
    notifications = new DashPayNotificationDAO(knex)
    apps = new AppConnectDAO(knex)
    links = new StashedLinkDAO(knex)
    await wallets.saveWallet('enc-1', WALLET, 'testnet', null)
    await wallets.saveWallet('enc-2', OTHER, 'testnet', null)
  })

  it('deduplicates notifications and marks them read', async () => {
    await notifications.upsertBatch([
      {
        id: 'req:1',
        walletId: WALLET,
        identityId: 'id-a',
        kind: 'contact_request',
        title: 'Contact request',
        body: 'alice.dash wants to connect',
        counterpartyId: 'id-b',
        txid: null,
        readAt: null,
        createdAt: 100,
      },
      {
        id: 'pay:1',
        walletId: WALLET,
        identityId: 'id-a',
        kind: 'payment_received',
        title: 'Payment received',
        body: 'From alice.dash',
        counterpartyId: 'id-b',
        txid: 'tx-1',
        readAt: null,
        createdAt: 200,
      },
    ])
    // Duplicate upsert is ignored.
    await notifications.upsertBatch([{
      id: 'req:1',
      walletId: WALLET,
      identityId: 'id-a',
      kind: 'contact_request',
      title: 'Changed',
      body: 'Changed',
      counterpartyId: 'id-b',
      txid: null,
      readAt: null,
      createdAt: 100,
    }])

    const list = await notifications.listByWallet(WALLET)
    expect(list).toHaveLength(2)
    expect(list[0].id).toBe('pay:1')
    expect(list[1].title).toBe('Contact request')
    expect(await notifications.getUnreadCount(WALLET)).toBe(2)

    await notifications.markRead(WALLET, ['pay:1'])
    expect(await notifications.getUnreadCount(WALLET)).toBe(1)

    await notifications.markRead(WALLET)
    expect(await notifications.getUnreadCount(WALLET)).toBe(0)
  })

  it('inserts, revokes, and cascades app connect grants on wallet delete', async () => {
    await apps.insert({
      id: 'grant-1',
      walletId: WALLET,
      identityId: 'id-a',
      appName: 'Demo App',
      origin: 'https://demo.app',
      contractId: 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec',
      keyIds: [6, 7],
      status: 'active',
      createdAt: 500,
      revokedAt: null,
    })

    const initial = await apps.listByWallet(WALLET)
    expect(initial).toHaveLength(1)
    expect(initial[0].keyIds).toEqual([6, 7])
    expect(initial[0].status).toBe('active')

    await apps.revoke(WALLET, 'grant-1', 600)
    const revoked = await apps.getById(WALLET, 'grant-1')
    expect(revoked?.status).toBe('revoked')
    expect(revoked?.revokedAt).toBe(600)

    await wallets.deleteWallet(WALLET)
    expect(await apps.listByWallet(WALLET)).toEqual([])
  })

  it('stores and prunes expired network-scoped stashed links', async () => {
    await links.upsert({
      network: 'testnet',
      id: 'aaa111',
      kind: 'invitation',
      encrypted_uri: 'b64:test',
      stashed_at: 100,
      expires_at: 200,
    })
    await links.upsert({
      network: 'testnet',
      id: 'bbb222',
      kind: 'contact',
      encrypted_uri: 'b64:keep',
      stashed_at: 150,
      expires_at: 500,
    })

    const active = await links.listByNetwork('testnet', 300)
    expect(active.map(entry => entry.id)).toEqual(['bbb222'])
    expect(await links.getRowById('testnet', 'aaa111')).toBeNull()
  })
})
