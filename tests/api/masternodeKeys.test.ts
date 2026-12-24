import {beforeEach, describe, expect, it} from 'vitest'
import {bytesToHex} from '@noble/hashes/utils.js'
import {Knex} from 'knex'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {MasternodeKeyDAO} from '../../src/main/src/database/MasternodeKeyDAO'
import {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import {WalletCredentialsService} from '../../src/main/src/services/wallet/WalletCredentialsService'
import {platformNodeId} from '../../src/main/src/utils/platformNodeKeys'
import {harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

describe('masternode keys persistence', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let masternodeKeyDAO: MasternodeKeyDAO
  let transactionDAO: TransactionDAO
  let credentials: WalletCredentialsService
  let walletId: string

  beforeEach(async () => {
    const wired = await harness()
    knex = wired.knex
    walletDAO = wired.walletDAO
    masternodeKeyDAO = wired.masternodeKeyDAO
    transactionDAO = wired.transactionDAO
    credentials = wired.walletCredentialsService
    walletId = await wired.createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'mainnet', PASSWORD)
  })

  async function dropKeys(): Promise<void> {
    await knex('wallet').where('wallet_id', walletId).update({
      masternode_collateral_xpub: null,
      masternode_voting_xpub: null,
      masternode_owner_xpub: null,
      masternode_operator_public_key: null,
      masternode_operator_chain_code: null,
    })
    await knex('platform_node_keys').where('wallet_id', walletId).delete()
  }

  it('writes the provider keys and the platform key batch when the wallet is created', async () => {
    const keys = await walletDAO.getMasternodeKeys(walletId)
    const platform = await masternodeKeyDAO.getPlatformNodeKeys(walletId)

    expect(bytesToHex(keys!.operatorPublicKey)).toBe('ad794d053504db3727c1f51aea2112e440fadbade687a9c0243b61523c8ab8eb64061f0a5ec5d8df4b7ec8bdfe722c19')
    expect(platform).toHaveLength(100)
    expect(platform[0]).toMatchObject({keyIndex: 0, used: false})
    expect(bytesToHex(platform[0].publicKey)).toBe('3130c14339391cf26a68d86879e180ee9a16b660f5aa91f560f67c0abe8cf789')
    expect(bytesToHex(platformNodeId(platform[0].publicKey))).toBe('302f2615e6955cce8ed3cff81e8011bfd3a2991f')
    expect(platform[0].encryptedPrivateKey).not.toBe('')
  })

  it('backfills a wallet that has none on the next password check', async () => {
    const createdKeys = await walletDAO.getMasternodeKeys(walletId)
    const createdPlatform = (await masternodeKeyDAO.getPlatformNodeKeys(walletId))
      .map(({keyIndex, publicKey, used}) => ({keyIndex, publicKey: bytesToHex(publicKey), used}))
    await dropKeys()

    expect(await credentials.verifyWalletPassword(walletId, PASSWORD)).toBe(true)
    expect(await walletDAO.getMasternodeKeys(walletId)).toEqual(createdKeys)
    expect((await masternodeKeyDAO.getPlatformNodeKeys(walletId))
      .map(({keyIndex, publicKey, used}) => ({keyIndex, publicKey: bytesToHex(publicKey), used})))
      .toEqual(createdPlatform)
  })

  it('passes concurrent password checks that both backfill', async () => {
    await dropKeys()

    const results = await Promise.all([
      credentials.verifyWalletPassword(walletId, PASSWORD),
      credentials.verifyWalletPassword(walletId, PASSWORD),
    ])

    expect(results).toEqual([true, true])
    expect(await knex('wallet').where('wallet_id', walletId).count({n: '*'})).toEqual([{n: 1}])
    expect(await masternodeKeyDAO.getPlatformNodeKeys(walletId)).toHaveLength(100)
  })

  it('does not backfill on a wrong password', async () => {
    await dropKeys()

    expect(await credentials.verifyWalletPassword(walletId, 'wrong password')).toBe(false)
    expect(await walletDAO.hasMasternodeKeys(walletId)).toBe(false)
    expect(await masternodeKeyDAO.getPlatformNodeKeys(walletId)).toEqual([])
  })

  it('grows the platform key pool past the indexes already used', async () => {
    const before = await masternodeKeyDAO.getPlatformNodeKeys(walletId)
    await masternodeKeyDAO.markPlatformNodeKeysUsed(walletId, before.map(({keyIndex}) => keyIndex))

    expect(await credentials.verifyWalletPassword(walletId, PASSWORD)).toBe(true)

    const after = await masternodeKeyDAO.getPlatformNodeKeys(walletId)
    expect(after).toHaveLength(200)
    expect(after[100].keyIndex).toBe(100)
    expect(after.filter(({used}) => !used)).toHaveLength(100)
  })

  it('selects only special transactions for the provider history scan', async () => {
    await knex('transactions').insert([
      {wallet_id: walletId, txid: 'aa'.repeat(32), block_height: 1, block_hash: 'h', block_time: 0, raw: Buffer.from('01000000', 'hex')},
      {wallet_id: walletId, txid: 'bb'.repeat(32), block_height: 2, block_hash: 'h', block_time: 0, raw: Buffer.from('03000100', 'hex')},
    ])

    const raw = await transactionDAO.getRawSpecialTransactions(walletId)
    expect(raw.map(bytesToHex)).toEqual(['03000100'])
  })
})
