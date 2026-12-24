import { beforeEach, describe, expect, it } from 'vitest'
import type { Knex } from 'knex'
import { GiftCardDAO } from '../../src/main/src/database/GiftCardDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import { Preferences } from '../../src/main/src/preferences'
import { GiftCardService, type SecretCipher } from '../../src/main/src/services/app/GiftCardService'
import type { WalletService } from '../../src/main/src/services/wallet/WalletService'
import { getKnex, migrateKnex } from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'

const testCipher: SecretCipher = {
  encrypt: plaintext => `enc:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: ciphertext => {
    if (!ciphertext.startsWith('enc:')) throw new Error('bad ciphertext')
    return Buffer.from(ciphertext.slice(4), 'base64').toString('utf8')
  },
}

describe('GiftCardDAO & GiftCardService', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let giftCardDAO: GiftCardDAO
  let preferences: Preferences
  let service: GiftCardService

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    giftCardDAO = new GiftCardDAO(knex)
    preferences = Preferences.default()
    service = new GiftCardService(
      walletDAO,
      giftCardDAO,
      preferences,
      {} as WalletService,
      testCipher,
    )
    await walletDAO.saveWallet('enc-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'mainnet', null)
  })

  it('keeps all providers off by default and enforces network restrictions', async () => {
    const testnetProviders = await service.getProviders(WALLET_A)
    expect(testnetProviders).toHaveLength(4)
    expect(testnetProviders.every(p => p.enabled === false)).toBe(true)
    expect(testnetProviders.find(p => p.provider === 'ctx')?.supportedOnNetwork).toBe(true)
    expect(testnetProviders.find(p => p.provider === 'cardsrelay')?.supportedOnNetwork).toBe(true)
    expect(testnetProviders.find(p => p.provider === 'piggy')?.supportedOnNetwork).toBe(false)
    expect(testnetProviders.find(p => p.provider === 'bitrefill')?.supportedOnNetwork).toBe(false)

    const updated = await service.setProviderEnabled(WALLET_A, 'ctx', true)
    expect(updated.find(p => p.provider === 'ctx')?.enabled).toBe(true)

    const mainnetProviders = await service.getProviders(WALLET_B)
    expect(mainnetProviders.every(p => p.supportedOnNetwork === true)).toBe(true)
  })

  it('persists accounts and orders with bigint duffs and cascades on deleteWallet', async () => {
    await giftCardDAO.upsertAccount({
      wallet_id: WALLET_A,
      provider: 'ctx',
      email: 'alice@example.com',
      encrypted_tokens: testCipher.encrypt(JSON.stringify({ accessToken: 'tok-1' })),
      updated_at: 100,
    })

    await giftCardDAO.upsertOrder({
      wallet_id: WALLET_A,
      order_id: 'ord-100',
      provider: 'ctx',
      merchant_id: 'amzn',
      merchant_name: 'Amazon',
      face_cents: 5000,
      currency: 'USD',
      dash_duffs: '185000000',
      discount_bps: 400,
      txid: 'a'.repeat(64),
      status: 'complete',
      encrypted_redemption: testCipher.encrypt(
        JSON.stringify({
          kind: 'redemption',
          redemption: {
            code: '600649123456',
            pin: '9876',
            claimLink: null,
            instructions: 'Show barcode at checkout.',
            barcode: { format: 'code128', content: '600649123456' },
            extras: [],
          },
        }),
      ),
      created_at: 100,
      updated_at: 120,
    })

    await giftCardDAO.upsertOrder({
      wallet_id: WALLET_B,
      order_id: 'ord-200',
      provider: 'piggy',
      merchant_id: 'sbux',
      merchant_name: 'Starbucks',
      face_cents: 2500,
      currency: 'USD',
      dash_duffs: '92500000',
      discount_bps: 350,
      txid: null,
      status: 'awaiting_payment',
      encrypted_redemption: null,
      created_at: 110,
      updated_at: 110,
    })

    const ordersA = await service.getOrders(WALLET_A)
    expect(ordersA).toHaveLength(1)
    expect(ordersA[0].dashDuffs).toBe(185_000_000n)
    expect(ordersA[0].redemption?.code).toBe('600649123456')
    expect(ordersA[0].redemption?.barcode?.format).toBe('code128')

    await walletDAO.deleteWallet(WALLET_A)

    expect(await giftCardDAO.listAccounts(WALLET_A)).toEqual([])
    expect(await giftCardDAO.listOrders(WALLET_A)).toEqual([])
    expect(await giftCardDAO.listOrders(WALLET_B)).toHaveLength(1)
  })
})
