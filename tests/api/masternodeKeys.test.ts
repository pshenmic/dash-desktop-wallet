import {beforeEach, describe, expect, it} from 'vitest'
import {bytesToHex} from '@noble/hashes/utils.js'
import {Knex} from 'knex'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {WalletCredentialsService} from '../../src/main/src/services/wallet/WalletCredentialsService'
import {harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

describe('masternode keys persistence', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let credentials: WalletCredentialsService
  let walletId: string

  beforeEach(async () => {
    const wired = await harness()
    knex = wired.knex
    walletDAO = wired.walletDAO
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
  }

  it('writes the provider keys when the wallet is created', async () => {
    const keys = await walletDAO.getMasternodeKeys(walletId)

    expect(bytesToHex(keys!.operatorPublicKey)).toBe('ad794d053504db3727c1f51aea2112e440fadbade687a9c0243b61523c8ab8eb64061f0a5ec5d8df4b7ec8bdfe722c19')
  })

  it('backfills a wallet that has none on the next password check', async () => {
    const created = await walletDAO.getMasternodeKeys(walletId)
    await dropKeys()

    expect(await credentials.verifyWalletPassword(walletId, PASSWORD)).toBe(true)
    expect(await walletDAO.getMasternodeKeys(walletId)).toEqual(created)
  })

  it('passes concurrent password checks that both backfill', async () => {
    const created = await walletDAO.getMasternodeKeys(walletId)
    await dropKeys()

    const results = await Promise.all([
      credentials.verifyWalletPassword(walletId, PASSWORD),
      credentials.verifyWalletPassword(walletId, PASSWORD),
    ])

    expect(results).toEqual([true, true])
    expect(await knex('wallet').where('wallet_id', walletId).count({n: '*'})).toEqual([{n: 1}])
    expect(await walletDAO.getMasternodeKeys(walletId)).toEqual(created)
  })

  it('does not backfill on a wrong password', async () => {
    await dropKeys()

    expect(await credentials.verifyWalletPassword(walletId, 'wrong password')).toBe(false)
    expect(await walletDAO.hasMasternodeKeys(walletId)).toBe(false)
  })
})
