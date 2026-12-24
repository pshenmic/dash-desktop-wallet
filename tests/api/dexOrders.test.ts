import { beforeEach, describe, expect, it } from 'vitest'
import type { Knex } from 'knex'
import { DexOrderDAO } from '../../src/main/src/database/DexOrderDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import type { DexOrder } from '../../src/main/src/types/Dex'
import { getKnex, migrateKnex } from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'

function sampleOrder(walletId: string, orderId: string, overrides: Partial<DexOrder> = {}): DexOrder {
  return {
    walletId,
    orderId,
    provider: 'near',
    direction: 'buy',
    fromAsset: 'BTC',
    fromChain: 'BTC',
    toAsset: 'DASH',
    toChain: 'DASH',
    depositAddress: 'bc1qdepositaddress000000000000000000000000',
    depositMemo: null,
    refundAddress: 'bc1qrefundaddress0000000000000000000000000',
    recipientAddress: 'Xrecipientaddress00000000000000000',
    amountIn: '0.01',
    expectedOut: '25.5',
    actualOut: null,
    txid: null,
    outboundTxHash: null,
    explorerUrl: 'https://explorer.near-intents.org/transactions/bc1qdeposit',
    refundReason: null,
    status: 'awaitingDeposit',
    expiresAt: 2_000_000,
    createdAt: 1_996_400,
    updatedAt: 1_996_400,
    ...overrides,
  }
}

describe('DexOrderDAO', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let dexOrderDAO: DexOrderDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    dexOrderDAO = new DexOrderDAO(knex)
    await walletDAO.saveWallet('enc-a', WALLET_A, 'mainnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'mainnet', null)
  })

  it('upserts, lists newest first, updates status, and deletes orders per wallet', async () => {
    await dexOrderDAO.upsert(sampleOrder(WALLET_A, 'ord-1', { createdAt: 100, updatedAt: 100 }))
    await dexOrderDAO.upsert(sampleOrder(WALLET_A, 'ord-2', {
      provider: 'maya',
      direction: 'sell',
      fromAsset: 'DASH',
      fromChain: 'DASH',
      toAsset: 'BTC',
      toChain: 'BTC',
      depositMemo: '=:b:bc1qdest:38000/1/0',
      txid: 'a'.repeat(64),
      status: 'pending',
      createdAt: 200,
      updatedAt: 200,
    }))
    await dexOrderDAO.upsert(sampleOrder(WALLET_B, 'ord-b'))

    const listed = await dexOrderDAO.listByWallet(WALLET_A)
    expect(listed.map(o => o.orderId)).toEqual(['ord-2', 'ord-1'])
    expect(listed[0].depositMemo).toBe('=:b:bc1qdest:38000/1/0')

    const updated = await dexOrderDAO.updateStatus(WALLET_A, 'ord-2', {
      status: 'completed',
      actualOut: '0.00039',
      outboundTxHash: 'b'.repeat(64),
      updatedAt: 300,
    })
    expect(updated?.status).toBe('completed')
    expect(updated?.actualOut).toBe('0.00039')
    expect(updated?.outboundTxHash).toBe('b'.repeat(64))

    await dexOrderDAO.delete(WALLET_A, 'ord-1')
    expect((await dexOrderDAO.listByWallet(WALLET_A)).map(o => o.orderId)).toEqual(['ord-2'])
  })

  it('cascades deletion when a wallet is removed', async () => {
    await dexOrderDAO.upsert(sampleOrder(WALLET_A, 'ord-a'))
    await dexOrderDAO.upsert(sampleOrder(WALLET_B, 'ord-b'))

    await walletDAO.deleteWallet(WALLET_A)

    expect(await dexOrderDAO.listByWallet(WALLET_A)).toEqual([])
    expect((await dexOrderDAO.listByWallet(WALLET_B)).map(o => o.orderId)).toEqual(['ord-b'])
  })
})
