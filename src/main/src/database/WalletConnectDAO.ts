import type { Knex } from 'knex'
import type { WalletConnectSession, WalletConnectSessionRow } from '../types/WalletConnect'

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function toSession(row: WalletConnectSessionRow): WalletConnectSession {
  return {
    walletId: row.wallet_id,
    topic: row.topic,
    peerName: row.peer_name,
    peerUrl: row.peer_url,
    peerDescription: row.peer_description,
    peerIcon: row.peer_icon,
    chains: parseStringArray(row.chains_json),
    methods: parseStringArray(row.methods_json),
    expiry: row.expiry,
    createdAt: row.created_at,
  }
}

export class WalletConnectDAO {
  constructor(private readonly knex: Knex) {}

  async listByWallet(walletId: string): Promise<WalletConnectSession[]> {
    const rows = await this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
    return rows.map(toSession)
  }

  async listRowsByWallet(walletId: string): Promise<WalletConnectSessionRow[]> {
    return this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
  }

  async getRow(walletId: string, topic: string): Promise<WalletConnectSessionRow | null> {
    const row = await this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where({ wallet_id: walletId, topic })
      .first()
    return row ?? null
  }

  async upsert(row: WalletConnectSessionRow): Promise<void> {
    await this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .insert(row)
      .onConflict(['wallet_id', 'topic'])
      .merge()
  }

  async delete(walletId: string, topic: string): Promise<number> {
    return this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where({ wallet_id: walletId, topic })
      .del()
  }

  async deleteByWallet(walletId: string): Promise<number> {
    return this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where('wallet_id', walletId)
      .del()
  }

  async deleteExpired(nowSecs: number): Promise<number> {
    return this.knex<WalletConnectSessionRow>('walletconnect_sessions')
      .where('expiry', '<=', nowSecs)
      .del()
  }
}
