import {describe, it, expect, beforeEach, afterEach} from 'vitest'
import type {Knex} from 'knex'
import type {AppliedBlock, AppliedTx} from '../../src/main/p2p/types/walletSync'
import {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import {getKnex, migrateKnex} from '../../src/main/src/utils'

const WALLET = 'w1'
const OWNED = 'core-1'
const BLOCK_TIME = 1_700_000_000

let knex: Knex
let transactionDAO: TransactionDAO

beforeEach(async () => {
  knex = getKnex()
  await migrateKnex(knex)
  await knex('wallet').insert({wallet_id: WALLET, network: 'testnet', encrypted_mnemonic: 'm'})
  transactionDAO = new TransactionDAO(knex)
})

afterEach(async () => {
  await knex.destroy()
})

const header = (type: number): Uint8Array => new Uint8Array([3, 0, type, 0])

const tx = (txid: string, raw: Uint8Array): AppliedTx => ({
  txid,
  raw,
  inputs: [],
  outputs: [{vout: 0, address: OWNED, satoshis: '500', isMine: true}],
})

const block = (txs: AppliedTx[]): AppliedBlock => ({
  walletId: WALLET,
  height: 2_300_000,
  blockHash: 'hash',
  blockTime: BLOCK_TIME,
  txs,
  spends: [],
})

describe('transaction type from stored raw bytes', () => {
  it('reads a coinbase type from the header in the p2p store', async () => {
    await transactionDAO.applyBlock(block([tx('coinbase', header(5))]))

    const [row] = await transactionDAO.getTransactionsByWallet(WALLET)
    expect(row.type).toBe('COINBASE')
  })

  it('keeps the type on a locally recorded pending transaction', async () => {
    await transactionDAO.recordPendingTx(WALLET, tx('pending', header(0)), true)

    const [row] = await transactionDAO.getTransactionsByWallet(WALLET)
    expect(row.type).toBe('CLASSIC')
  })

  it('returns null for an unknown or truncated header', async () => {
    await transactionDAO.applyBlock(block([
      tx('unknown', header(13)),
      tx('short', new Uint8Array([3, 0])),
    ]))

    const rows = await transactionDAO.getTransactionsByWallet(WALLET)
    expect(rows.map(row => row.type)).toEqual([null, null])
  })
})
