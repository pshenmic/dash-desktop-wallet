import {beforeEach, describe, expect, it} from 'vitest'
import type {Knex} from 'knex'
import {ProposalDAO} from '../../src/main/src/database/ProposalDAO'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {getKnex, migrateKnex} from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'

describe('ProposalDAO', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let proposalDAO: ProposalDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    proposalDAO = new ProposalDAO(knex)
    await walletDAO.saveWallet('enc-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'testnet', null)
  })

  it('inserts, reads, updates, deletes, and preserves bigint payment amounts', async () => {
    await proposalDAO.insert({
      walletId: WALLET_A,
      id: 'prop-1',
      proposalHash: 'aa'.repeat(32),
      name: 'first-proposal',
      url: 'https://dash.org/first',
      paymentAddress: 'yNPbcFfabtNmmxKdGwhHomdYfVs6gikbPf',
      paymentAmountDuffs: 12_345_678_901_234n,
      paymentCount: 3,
      firstSuperblockHeight: 4248,
      startEpoch: 1_800_000_000,
      endEpoch: 1_800_010_800,
      collateralTxid: 'bb'.repeat(32),
      govobjHex: 'deadbeef',
      status: 'waiting_confirmations',
      error: null,
      createdAt: 100,
      updatedAt: 100,
    })

    await proposalDAO.insert({
      walletId: WALLET_A,
      id: 'prop-2',
      proposalHash: 'cc'.repeat(32),
      name: 'second-proposal',
      url: 'https://dash.org/second',
      paymentAddress: 'yNPbcFfabtNmmxKdGwhHomdYfVs6gikbPf',
      paymentAmountDuffs: 100_000_000n,
      paymentCount: 1,
      firstSuperblockHeight: 4272,
      startEpoch: 1_800_003_600,
      endEpoch: 1_800_007_200,
      collateralTxid: null,
      govobjHex: null,
      status: 'waiting_confirmations',
      error: null,
      createdAt: 200,
      updatedAt: 200,
    })

    const list = await proposalDAO.listByWallet(WALLET_A)
    expect(list.map(p => p.id)).toEqual(['prop-2', 'prop-1'])
    expect(list[1].paymentAmountDuffs).toBe(12_345_678_901_234n)
    expect(await proposalDAO.getByHash(WALLET_A, 'aa'.repeat(32))).toMatchObject({id: 'prop-1'})
    expect(await proposalDAO.listByWallet(WALLET_B)).toEqual([])

    await proposalDAO.update(WALLET_A, 'prop-1', {status: 'submitted', error: null, updatedAt: 300})
    const updated = await proposalDAO.getById(WALLET_A, 'prop-1')
    expect(updated?.status).toBe('submitted')
    expect(updated?.updatedAt).toBe(300)

    expect(await proposalDAO.delete(WALLET_A, 'prop-2')).toBe(true)
    expect(await proposalDAO.delete(WALLET_A, 'missing')).toBe(false)
    expect(await proposalDAO.listByWallet(WALLET_A)).toHaveLength(1)
  })

  it('isolates wallets and cascades deletion via deleteWallet', async () => {
    await proposalDAO.insert({
      walletId: WALLET_A,
      id: 'a-1',
      proposalHash: '11'.repeat(32),
      name: 'wallet-a-prop',
      url: 'https://dash.org/a',
      paymentAddress: 'yNPbcFfabtNmmxKdGwhHomdYfVs6gikbPf',
      paymentAmountDuffs: 100_000_000n,
      paymentCount: 1,
      firstSuperblockHeight: 4248,
      startEpoch: 10,
      endEpoch: 20,
      collateralTxid: null,
      govobjHex: null,
      status: 'waiting_confirmations',
      error: null,
      createdAt: 1,
      updatedAt: 1,
    })

    await proposalDAO.insert({
      walletId: WALLET_B,
      id: 'b-1',
      proposalHash: '22'.repeat(32),
      name: 'wallet-b-prop',
      url: 'https://dash.org/b',
      paymentAddress: 'yNPbcFfabtNmmxKdGwhHomdYfVs6gikbPf',
      paymentAmountDuffs: 200_000_000n,
      paymentCount: 2,
      firstSuperblockHeight: 4272,
      startEpoch: 10,
      endEpoch: 20,
      collateralTxid: null,
      govobjHex: null,
      status: 'ready_to_submit',
      error: null,
      createdAt: 2,
      updatedAt: 2,
    })

    await walletDAO.deleteWallet(WALLET_A)

    expect(await proposalDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await proposalDAO.listByWallet(WALLET_B)).toHaveLength(1)
  })
})
