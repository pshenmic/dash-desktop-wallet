import { describe, it, expect, beforeEach } from 'vitest'
import type { Knex } from 'knex'
import { TransactionNoteDAO } from '../../src/main/src/database/TransactionNoteDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import { TransactionNoteService } from '../../src/main/src/services/wallet/TransactionNoteService'
import { getKnex, migrateKnex } from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'
const TX_1 = 'A'.repeat(64)
const TX_2 = 'b'.repeat(64)

describe('TransactionNoteDAO & TransactionNoteService', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let noteDAO: TransactionNoteDAO
  let service: TransactionNoteService

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    noteDAO = new TransactionNoteDAO(knex)
    service = new TransactionNoteService(walletDAO, noteDAO)
    await walletDAO.saveWallet('enc-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'testnet', null)
  })

  it('normalizes txid to lowercase, trims notes, and upserts cleanly', async () => {
    const saved = await noteDAO.upsert(WALLET_A, `  ${TX_1}  `, '  Dinner with team  ', 'expense', 100)
    expect(saved).toEqual({
      walletId: WALLET_A,
      txid: TX_1.toLowerCase(),
      note: 'Dinner with team',
      taxCategory: 'expense',
      updatedAt: 100,
    })

    const updated = await noteDAO.upsert(WALLET_A, TX_1.toLowerCase(), 'Updated note', 'masternode_reward', 200)
    expect(updated).toEqual({
      walletId: WALLET_A,
      txid: TX_1.toLowerCase(),
      note: 'Updated note',
      taxCategory: 'masternode_reward',
      updatedAt: 200,
    })

    expect(await noteDAO.listByWallet(WALLET_A)).toHaveLength(1)
    expect(await noteDAO.listByWallet(WALLET_B)).toEqual([])
  })

  it('deletes the row when both note and tax category are cleared', async () => {
    await noteDAO.upsert(WALLET_A, TX_1, 'Keep me', 'gift', 10)
    const noteCleared = await noteDAO.upsert(WALLET_A, TX_1, '   ', 'gift', 11)
    expect(noteCleared?.note).toBeNull()
    expect(noteCleared?.taxCategory).toBe('gift')

    const allCleared = await noteDAO.upsert(WALLET_A, TX_1, null, null, 12)
    expect(allCleared).toBeNull()
    expect(await noteDAO.listByWallet(WALLET_A)).toEqual([])
  })

  it('supports explicit delete and isolates wallets', async () => {
    await noteDAO.upsert(WALLET_A, TX_1, 'Wallet A note', 'income', 1)
    await noteDAO.upsert(WALLET_B, TX_1, 'Wallet B note', 'trading', 2)

    await noteDAO.delete(WALLET_A, TX_1)

    expect(await noteDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await noteDAO.listByWallet(WALLET_B)).toEqual([
      {
        walletId: WALLET_B,
        txid: TX_1.toLowerCase(),
        note: 'Wallet B note',
        taxCategory: 'trading',
        updatedAt: 2,
      },
    ])
  })

  it('rejects empty txids, oversized notes, and invalid categories', async () => {
    await expect(noteDAO.upsert(WALLET_A, '   ', 'x', null)).rejects.toThrow('Invalid transaction id')
    await expect(noteDAO.upsert(WALLET_A, TX_2, 'a'.repeat(10_001), null)).rejects.toThrow('maximum length')
    await expect(noteDAO.upsert(WALLET_A, TX_2, 'x', 'unknown' as never)).rejects.toThrow('Invalid tax category')
  })

  it('rejects service operations for unknown wallets and cascades on deleteWallet', async () => {
    await expect(service.getNotes('missing')).rejects.toThrow()
    await expect(service.setNote('missing', TX_1, 'x', 'income')).rejects.toThrow()

    await service.setNote(WALLET_A, TX_1, 'Saved note', 'mining')
    await service.setNote(WALLET_B, TX_2, 'Survivor note', 'transfer')

    await walletDAO.deleteWallet(WALLET_A)

    expect(await noteDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await noteDAO.listByWallet(WALLET_B)).toHaveLength(1)
  })
})
