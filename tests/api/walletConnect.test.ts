import { beforeEach, describe, expect, it } from 'vitest'
import type { Knex } from 'knex'
import { WalletConnectDAO } from '../../src/main/src/database/WalletConnectDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import { getKnex, migrateKnex } from '../../src/main/src/utils'

describe('WalletConnectDAO', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let dao: WalletConnectDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    dao = new WalletConnectDAO(knex)
    await walletDAO.saveWallet('enc-w1', 'w1', 'testnet', null)
    await walletDAO.saveWallet('enc-w2', 'w2', 'testnet', null)
  })

  it('upserts, lists, deletes, and prunes expired sessions per wallet', async () => {
    await dao.upsert({
      wallet_id: 'w1',
      topic: 'aa'.repeat(32),
      peer_name: 'DashPay Demo',
      peer_url: 'https://demo.dash.org',
      peer_description: 'Demo dApp',
      peer_icon: null,
      chains_json: JSON.stringify(['dashevo:dash-testnet-51']),
      methods_json: JSON.stringify(['dashevo_getIdentities']),
      encrypted_session_blob: 'ss:blob',
      expiry: 2_000_000_000,
      created_at: 1_700_000_000,
    })
    await dao.upsert({
      wallet_id: 'w1',
      topic: 'bb'.repeat(32),
      peer_name: 'Expired dApp',
      peer_url: '',
      peer_description: '',
      peer_icon: null,
      chains_json: '[]',
      methods_json: '[]',
      encrypted_session_blob: 'ss:old',
      expiry: 100,
      created_at: 90,
    })
    await dao.upsert({
      wallet_id: 'w2',
      topic: 'cc'.repeat(32),
      peer_name: 'Other Wallet App',
      peer_url: '',
      peer_description: '',
      peer_icon: null,
      chains_json: '[]',
      methods_json: '[]',
      encrypted_session_blob: 'ss:other',
      expiry: 2_000_000_000,
      created_at: 1_700_000_000,
    })

    expect(await dao.listByWallet('w1')).toHaveLength(2)
    expect(await dao.deleteExpired(500)).toBe(1)
    expect((await dao.listByWallet('w1')).map(s => s.peerName)).toEqual(['DashPay Demo'])

    await walletDAO.deleteWallet('w1')
    expect(await dao.listByWallet('w1')).toHaveLength(0)
    expect(await dao.listByWallet('w2')).toHaveLength(1)
  })
})
