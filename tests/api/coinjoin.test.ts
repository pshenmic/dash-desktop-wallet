import { beforeEach, describe, expect, it } from 'vitest'
import type { Knex } from 'knex'
import { CoinJoinDAO } from '../../src/main/src/database/CoinJoinDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import { getKnex, migrateKnex } from '../../src/main/src/utils'
import { defaultCoinJoinSettings } from '../../src/main/src/utils/coinjoin'

const WALLET_A = 'cj-wallet-a'
const WALLET_B = 'cj-wallet-b'

describe('CoinJoinDAO', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let coinJoinDAO: CoinJoinDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    coinJoinDAO = new CoinJoinDAO(knex)
    await walletDAO.saveWallet('enc-cj-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-cj-b', WALLET_B, 'testnet', null)
  })

  it('persists settings per wallet with bigint target amounts', async () => {
    expect(await coinJoinDAO.getSettings(WALLET_A)).toBeNull()

    const settings = {
      ...defaultCoinJoinSettings(WALLET_A, '11'.repeat(32), 100),
      enabled: true,
      targetRounds: 8,
      targetAmountDuffs: 250_000_000_000n,
      multiSession: true,
      parallelSessions: 6,
    }
    await coinJoinDAO.upsertSettings(settings)

    expect(await coinJoinDAO.getSettings(WALLET_A)).toEqual(settings)
    expect(await coinJoinDAO.getSettings(WALLET_B)).toBeNull()
  })

  it('upserts, lists, deletes utxo rounds and cascades on deleteWallet', async () => {
    const txA = 'A'.repeat(64)
    const txB = 'b'.repeat(64)

    await coinJoinDAO.upsertUtxoRounds([
      { walletId: WALLET_A, txid: txA, vout: 0, denominationDuffs: 100_001_000n, rounds: 3, isCollateral: false, updatedAt: 10 },
      { walletId: WALLET_A, txid: txA, vout: 1, denominationDuffs: 40_000n, rounds: 0, isCollateral: true, updatedAt: 10 },
      { walletId: WALLET_B, txid: txB, vout: 0, denominationDuffs: 10_000_100n, rounds: 5, isCollateral: false, updatedAt: 10 },
    ])
    await coinJoinDAO.upsertSettings(defaultCoinJoinSettings(WALLET_A, '22'.repeat(32), 10))
    await coinJoinDAO.upsertSettings(defaultCoinJoinSettings(WALLET_B, '33'.repeat(32), 10))

    const rowsA = await coinJoinDAO.getUtxoRounds(WALLET_A)
    expect(rowsA).toHaveLength(2)
    expect(rowsA[0].txid).toBe(txA.toLowerCase())

    await coinJoinDAO.deleteUtxoRounds(WALLET_A, [{ txid: txA, vout: 1 }])
    expect(await coinJoinDAO.getUtxoRounds(WALLET_A)).toHaveLength(1)

    await walletDAO.deleteWallet(WALLET_A)
    expect(await coinJoinDAO.getSettings(WALLET_A)).toBeNull()
    expect(await coinJoinDAO.getUtxoRounds(WALLET_A)).toEqual([])
    expect(await coinJoinDAO.getSettings(WALLET_B)).not.toBeNull()
    expect(await coinJoinDAO.getUtxoRounds(WALLET_B)).toHaveLength(1)
  })
})
