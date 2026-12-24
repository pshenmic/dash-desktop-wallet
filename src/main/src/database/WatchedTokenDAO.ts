import type { Knex } from 'knex'
import type { TokenSource, WatchedToken, WatchedTokenRow } from '../types/PlatformToken'

function fromRow(row: WatchedTokenRow): WatchedToken {
  return {
    walletId: row.wallet_id,
    tokenId: row.token_id,
    contractId: row.contract_id,
    position: row.position,
    name: row.name,
    pluralName: row.plural_name,
    decimals: row.decimals,
    keepsTransferHistory: row.keeps_transfer_history === 1,
    transferable: row.transferable === 1,
    source: row.source === 'default' ? 'default' : 'added',
    addedAt: row.added_at,
  }
}

export class WatchedTokenDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  listByWallet = async (walletId: string): Promise<WatchedToken[]> => {
    const rows = await this.knex<WatchedTokenRow>('watched_tokens')
      .select(
        'wallet_id',
        'token_id',
        'contract_id',
        'position',
        'name',
        'plural_name',
        'decimals',
        'keeps_transfer_history',
        'transferable',
        'source',
        'added_at',
      )
      .where('wallet_id', walletId)
      .orderBy('added_at', 'asc')
      .orderBy('token_id', 'asc')
    return rows.map(fromRow)
  }

  get = async (walletId: string, tokenId: string): Promise<WatchedToken | null> => {
    const row = await this.knex<WatchedTokenRow>('watched_tokens')
      .select(
        'wallet_id',
        'token_id',
        'contract_id',
        'position',
        'name',
        'plural_name',
        'decimals',
        'keeps_transfer_history',
        'transferable',
        'source',
        'added_at',
      )
      .where({ wallet_id: walletId, token_id: tokenId })
      .first()
    return row ? fromRow(row) : null
  }

  upsert = async (token: WatchedToken): Promise<void> => {
    const row: WatchedTokenRow = {
      wallet_id: token.walletId,
      token_id: token.tokenId,
      contract_id: token.contractId,
      position: token.position,
      name: token.name,
      plural_name: token.pluralName,
      decimals: token.decimals,
      keeps_transfer_history: token.keepsTransferHistory ? 1 : 0,
      transferable: token.transferable ? 1 : 0,
      source: token.source as TokenSource,
      added_at: token.addedAt,
    }
    await this.knex('watched_tokens')
      .insert(row)
      .onConflict(['wallet_id', 'token_id'])
      .merge({
        contract_id: row.contract_id,
        position: row.position,
        name: row.name,
        plural_name: row.plural_name,
        decimals: row.decimals,
        keeps_transfer_history: row.keeps_transfer_history,
        transferable: row.transferable,
        source: row.source,
      })
  }

  delete = async (walletId: string, tokenId: string): Promise<number> => {
    return this.knex('watched_tokens')
      .where({ wallet_id: walletId, token_id: tokenId })
      .delete()
  }

  countAdded = async (walletId: string): Promise<number> => {
    const row = await this.knex('watched_tokens')
      .where({ wallet_id: walletId, source: 'added' })
      .count<{ count: string | number }>('* as count')
      .first()
    return Number(row?.count ?? 0)
  }
}
