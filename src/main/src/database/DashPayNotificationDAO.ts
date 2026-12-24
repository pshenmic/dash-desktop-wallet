import type {Knex} from 'knex'
import {MAX_NOTIFICATIONS} from '../constants/dashPayEnhancements'
import {
  DashPayNotification,
  DashPayNotificationRow,
  notificationFromRow,
} from '../types/DashPayEnhancements'

export class DashPayNotificationDAO {
  private readonly knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  async listByWallet(walletId: string, limit = MAX_NOTIFICATIONS): Promise<DashPayNotification[]> {
    const rows = await this.knex<DashPayNotificationRow>('dashpay_notifications')
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
      .limit(limit)
    return rows.map(notificationFromRow)
  }

  async upsertBatch(notifications: DashPayNotification[]): Promise<void> {
    if (notifications.length === 0) return
    await this.knex('dashpay_notifications')
      .insert(notifications.map(item => ({
        wallet_id: item.walletId,
        id: item.id,
        identity_id: item.identityId,
        kind: item.kind,
        title: item.title,
        body: item.body,
        counterparty_id: item.counterpartyId,
        txid: item.txid,
        read_at: item.readAt,
        created_at: item.createdAt,
      })))
      .onConflict(['wallet_id', 'id'])
      .ignore()
  }

  async markRead(walletId: string, ids?: string[]): Promise<number> {
    const now = Date.now()
    const query = this.knex('dashpay_notifications')
      .where('wallet_id', walletId)
      .whereNull('read_at')
    if (ids && ids.length > 0) query.whereIn('id', ids)
    return query.update({read_at: now})
  }

  async getUnreadCount(walletId: string): Promise<number> {
    const [row] = await this.knex('dashpay_notifications')
      .where('wallet_id', walletId)
      .whereNull('read_at')
      .count<{count: number | string}>({count: '*'})
    return Number(row?.count ?? 0)
  }
}
