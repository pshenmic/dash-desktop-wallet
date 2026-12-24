import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Knex } from 'knex'
import { IdentityDAO } from '../../src/main/src/database/IdentityDAO'
import { WalletDAO } from '../../src/main/src/database/WalletDAO'
import { WatchedTokenDAO } from '../../src/main/src/database/WatchedTokenDAO'
import { PlatformTokenService } from '../../src/main/src/services/platform/PlatformTokenService'
import type { PlatformWorkerService } from '../../src/main/src/services/platform/PlatformWorkerService'
import type { WatchedToken } from '../../src/main/src/types/PlatformToken'
import { getKnex, migrateKnex } from '../../src/main/src/utils'

const WALLET_A = 'wallet-a'
const WALLET_B = 'wallet-b'
const TOKEN_1 = '43gujrzZgXqcKBiScLa4T8XTDnRhenR9BLx8GWVHjPxF'
const TOKEN_2 = '7fnrcg1tWfnK7GAmKd2osdNNH78E7x7LYMnkewwPw73y'
const CONTRACT_1 = 'Bwr4WHCPz5rFVAD87RqTs3izo4zpzwsEdKPWUT1NS1C7'
const IDENTITY_1 = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'

function makeToken(walletId: string, tokenId: string, overrides: Partial<WatchedToken> = {}): WatchedToken {
  return {
    walletId,
    tokenId,
    contractId: CONTRACT_1,
    position: 0,
    name: 'TestToken',
    pluralName: 'TestTokens',
    decimals: 8,
    keepsTransferHistory: true,
    transferable: true,
    source: 'added',
    addedAt: 1_700_000_000,
    ...overrides,
  }
}

describe('WatchedTokenDAO & PlatformTokenService', () => {
  let knex: Knex
  let walletDAO: WalletDAO
  let identityDAO: IdentityDAO
  let watchedTokenDAO: WatchedTokenDAO

  beforeEach(async () => {
    knex = getKnex()
    await migrateKnex(knex)
    walletDAO = new WalletDAO(knex)
    identityDAO = new IdentityDAO(knex)
    watchedTokenDAO = new WatchedTokenDAO(knex)
    await walletDAO.saveWallet('enc-a', WALLET_A, 'testnet', null)
    await walletDAO.saveWallet('enc-b', WALLET_B, 'testnet', null)
    await identityDAO.insertIdentity(
      { walletId: WALLET_A, identifier: IDENTITY_1, identityIndex: 0, derivationPath: "m/9'/1'/0'/0/0" },
      null,
    )
  })

  it('upserts, lists, counts, and isolates watched tokens per wallet', async () => {
    await watchedTokenDAO.upsert(makeToken(WALLET_A, TOKEN_1, { addedAt: 10 }))
    await watchedTokenDAO.upsert(makeToken(WALLET_A, TOKEN_2, { name: 'Second', addedAt: 20 }))
    await watchedTokenDAO.upsert(makeToken(WALLET_B, TOKEN_1, { name: 'WalletBToken', addedAt: 5 }))

    expect(await watchedTokenDAO.countAdded(WALLET_A)).toBe(2)
    expect(await watchedTokenDAO.countAdded(WALLET_B)).toBe(1)

    await watchedTokenDAO.upsert(makeToken(WALLET_A, TOKEN_1, { name: 'Renamed', decimals: 6 }))
    const row = await watchedTokenDAO.get(WALLET_A, TOKEN_1)
    expect(row?.name).toBe('Renamed')
    expect(row?.decimals).toBe(6)

    const listA = await watchedTokenDAO.listByWallet(WALLET_A)
    expect(listA.map(item => item.tokenId)).toEqual([TOKEN_1, TOKEN_2])

    await watchedTokenDAO.delete(WALLET_A, TOKEN_1)
    expect(await watchedTokenDAO.countAdded(WALLET_A)).toBe(1)
    expect(await watchedTokenDAO.get(WALLET_B, TOKEN_1)).not.toBeNull()
  })

  it('cascades watched_tokens rows on deleteWallet', async () => {
    await watchedTokenDAO.upsert(makeToken(WALLET_A, TOKEN_1))
    await watchedTokenDAO.upsert(makeToken(WALLET_B, TOKEN_2))

    await walletDAO.deleteWallet(WALLET_A)

    expect(await watchedTokenDAO.listByWallet(WALLET_A)).toEqual([])
    expect(await watchedTokenDAO.listByWallet(WALLET_B)).toHaveLength(1)
  })

  it('validates PlatformTokenService inputs and persists verified tokens', async () => {
    const request = vi.fn(async (kind: string) => {
      if (kind === 'tokenInfo') {
        return {
          token: {
            tokenId: TOKEN_1,
            contractId: CONTRACT_1,
            position: 0,
            name: 'SatoshiUSD',
            pluralName: 'SatoshiUSD',
            decimals: 6,
            keepsTransferHistory: true,
            transferable: true,
            totalSupply: 1_000_000_000n,
            source: 'added',
          },
          unreadable: null,
        }
      }
      if (kind === 'tokenBalances') {
        return {
          balances: [
            {
              tokenId: TOKEN_1,
              source: 'added',
              token: {
                tokenId: TOKEN_1,
                contractId: CONTRACT_1,
                position: 0,
                name: 'SatoshiUSD',
                pluralName: 'SatoshiUSD',
                decimals: 6,
                keepsTransferHistory: true,
                transferable: true,
                totalSupply: 1_000_000_000n,
                source: 'added',
              },
              unreadable: null,
              balance: 25_500_000n,
            },
          ],
        }
      }
      throw new Error(`Unexpected kind: ${kind}`)
    })
    const service = new PlatformTokenService(
      walletDAO,
      identityDAO,
      watchedTokenDAO,
      { request } as unknown as PlatformWorkerService,
    )

    await expect(service.addWatchedToken(WALLET_A, 'invalid-id')).rejects.toThrow(/Base58/i)

    const added = await service.addWatchedToken(WALLET_A, TOKEN_1)
    expect(added.totalSupply).toBe(1_000_000_000n)
    expect(await watchedTokenDAO.countAdded(WALLET_A)).toBe(1)

    const balances = await service.getIdentityTokenBalances(WALLET_A, IDENTITY_1)
    expect(balances[0].balance).toBe(25_500_000n)

    await service.removeWatchedToken(WALLET_A, TOKEN_1)
    expect(await watchedTokenDAO.countAdded(WALLET_A)).toBe(0)
  })
})
