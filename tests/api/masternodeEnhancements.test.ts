import {beforeEach, describe, expect, it} from 'vitest'
import type {Knex} from 'knex'
import {MasternodeWithdrawalDAO} from '../../src/main/src/database/MasternodeWithdrawalDAO'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {WatchedMasternodeDAO} from '../../src/main/src/database/WatchedMasternodeDAO'
import {getKnex, migrateKnex} from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'
const PRO_TX_1 = 'a'.repeat(64)
const PRO_TX_2 = 'b'.repeat(64)

describe('masternode enhancements DAOs and wallet delete cascade', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let watchedDAO: WatchedMasternodeDAO
  let withdrawalDAO: MasternodeWithdrawalDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    watchedDAO = new WatchedMasternodeDAO(knex)
    withdrawalDAO = new MasternodeWithdrawalDAO(knex)
    await walletDAO.saveWallet('enc-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'testnet', null)
  })

  it('supports CRUD on watched_masternodes with uppercase normalization', async () => {
    const saved = await watchedDAO.upsert(WALLET_A, PRO_TX_1.toUpperCase(), 'Primary node', 100)
    expect(saved).toEqual({walletId: WALLET_A, proTxHash: PRO_TX_1, label: 'Primary node', addedAt: 100})

    const updated = await watchedDAO.upsert(WALLET_A, PRO_TX_1, 'Renamed node', 200)
    expect(updated.label).toBe('Renamed node')
    expect(updated.addedAt).toBe(100)

    await watchedDAO.upsert(WALLET_B, PRO_TX_2, 'Other wallet', 150)
    expect(await watchedDAO.getProTxHashes(WALLET_A)).toEqual([PRO_TX_1])
    expect(await watchedDAO.listByWallet(WALLET_B)).toHaveLength(1)

    await watchedDAO.remove(WALLET_A, PRO_TX_1.toUpperCase())
    expect(await watchedDAO.listByWallet(WALLET_A)).toEqual([])
  })

  it('supports CRUD and bigint fidelity on masternode_withdrawals', async () => {
    await withdrawalDAO.insert({
      walletId: WALLET_A,
      id: 'w1',
      proTxHash: PRO_TX_1,
      identityId: 'id-1',
      amountCredits: 123_456_789_012_345n,
      destinationAddress: 'yDest1',
      status: 'pending',
      transitionHash: null,
      error: null,
      createdAt: 1000,
      updatedAt: 1000,
    })
    await withdrawalDAO.insert({
      walletId: WALLET_A,
      id: 'w2',
      proTxHash: PRO_TX_2,
      identityId: 'id-2',
      amountCredits: 500_000_000n,
      destinationAddress: 'yDest2',
      status: 'failed',
      transitionHash: null,
      error: 'network error',
      createdAt: 2000,
      updatedAt: 2000,
    })

    await withdrawalDAO.updateStatus(WALLET_A, 'w1', {
      status: 'sent',
      transitionHash: 'st-hash-1',
      updatedAt: 1050,
    })

    const all = await withdrawalDAO.listByWallet(WALLET_A)
    expect(all.map(r => r.id)).toEqual(['w2', 'w1'])
    expect(all[1].amountCredits).toBe(123_456_789_012_345n)
    expect(all[1].status).toBe('sent')
    expect(all[1].transitionHash).toBe('st-hash-1')

    const filtered = await withdrawalDAO.listByWallet(WALLET_A, PRO_TX_1.toUpperCase())
    expect(filtered).toHaveLength(1)
    expect(filtered[0].id).toBe('w1')
  })

  it('deletes watched masternodes and withdrawals when wallet is deleted', async () => {
    await watchedDAO.upsert(WALLET_A, PRO_TX_1, 'A node', 100)
    await watchedDAO.upsert(WALLET_B, PRO_TX_2, 'B node', 100)
    await withdrawalDAO.insert({
      walletId: WALLET_A,
      id: 'wa',
      proTxHash: PRO_TX_1,
      identityId: 'id-a',
      amountCredits: 10_000_000n,
      destinationAddress: 'yA',
      status: 'sent',
      transitionHash: 'txa',
      error: null,
      createdAt: 1,
      updatedAt: 1,
    })
    await withdrawalDAO.insert({
      walletId: WALLET_B,
      id: 'wb',
      proTxHash: PRO_TX_2,
      identityId: 'id-b',
      amountCredits: 20_000_000n,
      destinationAddress: 'yB',
      status: 'sent',
      transitionHash: 'txb',
      error: null,
      createdAt: 1,
      updatedAt: 1,
    })

    await walletDAO.deleteWallet(WALLET_A)

    expect(await watchedDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await withdrawalDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await watchedDAO.listByWallet(WALLET_B)).toHaveLength(1)
    expect(await withdrawalDAO.listByWallet(WALLET_B)).toHaveLength(1)
  })
})
