import type {Knex} from 'knex'
import {
  AppConnectGrant,
  AppConnectGrantRow,
  appConnectGrantFromRow,
} from '../types/DashPayEnhancements'

export class AppConnectDAO {
  private readonly knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  async listByWallet(walletId: string): Promise<AppConnectGrant[]> {
    const rows = await this.knex<AppConnectGrantRow>('app_connect_grants')
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
    return rows.map(appConnectGrantFromRow)
  }

  async getById(walletId: string, id: string): Promise<AppConnectGrant | null> {
    const row = await this.knex<AppConnectGrantRow>('app_connect_grants')
      .where({wallet_id: walletId, id})
      .first()
    return row ? appConnectGrantFromRow(row) : null
  }

  async insert(grant: AppConnectGrant): Promise<void> {
    await this.knex('app_connect_grants').insert({
      wallet_id: grant.walletId,
      id: grant.id,
      identity_id: grant.identityId,
      app_name: grant.appName,
      origin: grant.origin,
      contract_id: grant.contractId,
      key_ids_json: JSON.stringify(grant.keyIds),
      status: grant.status,
      created_at: grant.createdAt,
      revoked_at: grant.revokedAt,
    })
  }

  async revoke(walletId: string, id: string, revokedAt: number): Promise<void> {
    await this.knex('app_connect_grants')
      .where({wallet_id: walletId, id})
      .update({status: 'revoked', revoked_at: revokedAt})
  }
}
