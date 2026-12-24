import type { Knex } from 'knex'
import type { GiftCardAccountRow, GiftCardOrderRow, GiftCardProviderId } from '../types/GiftCards'

export class GiftCardDAO {
  constructor(private readonly knex: Knex) {}

  async getAccount(walletId: string, provider: GiftCardProviderId): Promise<GiftCardAccountRow | null> {
    const row = await this.knex<GiftCardAccountRow>('gift_card_accounts')
      .where({ wallet_id: walletId, provider })
      .first()
    return row ?? null
  }

  async listAccounts(walletId: string): Promise<GiftCardAccountRow[]> {
    return this.knex<GiftCardAccountRow>('gift_card_accounts')
      .where({ wallet_id: walletId })
      .orderBy('provider', 'asc')
  }

  async upsertAccount(row: GiftCardAccountRow): Promise<void> {
    await this.knex<GiftCardAccountRow>('gift_card_accounts')
      .insert(row)
      .onConflict(['wallet_id', 'provider'])
      .merge({
        email: row.email,
        encrypted_tokens: row.encrypted_tokens,
        updated_at: row.updated_at,
      })
  }

  async deleteAccount(walletId: string, provider: GiftCardProviderId): Promise<void> {
    await this.knex<GiftCardAccountRow>('gift_card_accounts')
      .where({ wallet_id: walletId, provider })
      .del()
  }

  async getOrder(walletId: string, provider: GiftCardProviderId, orderId: string): Promise<GiftCardOrderRow | null> {
    const row = await this.knex<GiftCardOrderRow>('gift_card_orders')
      .where({ wallet_id: walletId, provider, order_id: orderId })
      .first()
    return row ?? null
  }

  async listOrders(walletId: string): Promise<GiftCardOrderRow[]> {
    return this.knex<GiftCardOrderRow>('gift_card_orders')
      .where({ wallet_id: walletId })
      .orderBy('created_at', 'desc')
  }

  async upsertOrder(row: GiftCardOrderRow): Promise<void> {
    await this.knex<GiftCardOrderRow>('gift_card_orders')
      .insert(row)
      .onConflict(['wallet_id', 'provider', 'order_id'])
      .merge({
        merchant_id: row.merchant_id,
        merchant_name: row.merchant_name,
        face_cents: row.face_cents,
        currency: row.currency,
        dash_duffs: row.dash_duffs,
        discount_bps: row.discount_bps,
        txid: row.txid,
        status: row.status,
        encrypted_redemption: row.encrypted_redemption,
        updated_at: row.updated_at,
      })
  }

  async updateOrderPayment(
    walletId: string,
    provider: GiftCardProviderId,
    orderId: string,
    txid: string,
    status: string,
    updatedAt: number,
  ): Promise<void> {
    await this.knex<GiftCardOrderRow>('gift_card_orders')
      .where({ wallet_id: walletId, provider, order_id: orderId })
      .update({
        txid,
        status,
        updated_at: updatedAt,
      })
  }

  async deleteOrder(walletId: string, provider: GiftCardProviderId, orderId: string): Promise<void> {
    await this.knex<GiftCardOrderRow>('gift_card_orders')
      .where({ wallet_id: walletId, provider, order_id: orderId })
      .del()
  }
}
