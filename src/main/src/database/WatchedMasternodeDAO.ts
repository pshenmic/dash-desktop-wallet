import type {Knex} from 'knex'
import type {WatchedMasternode, WatchedMasternodeRow} from '../types/MasternodeEnhancements'
import {normalizeProTxHash, normalizeWatchLabel} from '../utils/masternodeWithdrawAll'

function fromRow(row: WatchedMasternodeRow): WatchedMasternode {
  return {
    walletId: row.wallet_id,
    proTxHash: row.pro_tx_hash,
    label: row.label,
    addedAt: row.added_at,
  }
}

export class WatchedMasternodeDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  listByWallet = async (walletId: string): Promise<WatchedMasternode[]> => {
    const rows = await this.knex<WatchedMasternodeRow>('watched_masternodes')
      .select('wallet_id', 'pro_tx_hash', 'label', 'added_at')
      .where('wallet_id', walletId)
      .orderBy('added_at', 'desc')
    return rows.map(fromRow)
  }

  getProTxHashes = async (walletId: string): Promise<string[]> => {
    const rows = await this.knex<WatchedMasternodeRow>('watched_masternodes')
      .select('pro_tx_hash')
      .where('wallet_id', walletId)
    return rows.map(row => row.pro_tx_hash)
  }

  upsert = async (
    walletId: string,
    proTxHash: string,
    label?: string | null,
    addedAt: number = Math.floor(Date.now() / 1000),
  ): Promise<WatchedMasternode> => {
    const normalizedHash = normalizeProTxHash(proTxHash)
    const normalizedLabel = normalizeWatchLabel(label)
    const row: WatchedMasternodeRow = {
      wallet_id: walletId,
      pro_tx_hash: normalizedHash,
      label: normalizedLabel,
      added_at: addedAt,
    }
    await this.knex('watched_masternodes')
      .insert(row)
      .onConflict(['wallet_id', 'pro_tx_hash'])
      .merge({label: row.label})
    const saved = await this.knex<WatchedMasternodeRow>('watched_masternodes')
      .select('wallet_id', 'pro_tx_hash', 'label', 'added_at')
      .where({wallet_id: walletId, pro_tx_hash: normalizedHash})
      .first()
    return fromRow(saved ?? row)
  }

  remove = async (walletId: string, proTxHash: string): Promise<void> => {
    const normalizedHash = normalizeProTxHash(proTxHash)
    await this.knex('watched_masternodes')
      .where({wallet_id: walletId, pro_tx_hash: normalizedHash})
      .delete()
  }
}
