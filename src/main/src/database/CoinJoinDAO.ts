import type { Knex } from 'knex'
import { INSERT_CHUNK_SIZE } from '../constants/database'
import type {
  CoinJoinSettings,
  CoinJoinSettingsRow,
  CoinJoinUtxoRound,
  CoinJoinUtxoRoundRow,
} from '../types/CoinJoin'
import type { Outpoint } from '../types/CoinSelection'
import { chunk } from '../utils/chunk'

function settingsFromRow(row: CoinJoinSettingsRow): CoinJoinSettings {
  return {
    walletId: row.wallet_id,
    enabled: Boolean(row.enabled),
    targetRounds: row.target_rounds,
    targetAmountDuffs: BigInt(row.target_amount_duffs),
    multiSession: Boolean(row.multi_session),
    parallelSessions: row.parallel_sessions,
    denominationCap: row.denomination_cap,
    denominationGoal: row.denomination_goal,
    saltHex: row.salt_hex,
    updatedAt: row.updated_at,
  }
}

function utxoRoundFromRow(row: CoinJoinUtxoRoundRow): CoinJoinUtxoRound {
  return {
    walletId: row.wallet_id,
    txid: row.txid,
    vout: row.vout,
    denominationDuffs: BigInt(row.denomination_duffs),
    rounds: row.rounds,
    isCollateral: Boolean(row.is_collateral),
    updatedAt: row.updated_at,
  }
}

export class CoinJoinDAO {
  constructor(private readonly knex: Knex) {}

  async getSettings(walletId: string): Promise<CoinJoinSettings | null> {
    const row = await this.knex<CoinJoinSettingsRow>('coinjoin_settings')
      .where({ wallet_id: walletId })
      .first()
    return row ? settingsFromRow(row) : null
  }

  async upsertSettings(settings: CoinJoinSettings): Promise<CoinJoinSettings> {
    const row: CoinJoinSettingsRow = {
      wallet_id: settings.walletId,
      enabled: settings.enabled ? 1 : 0,
      target_rounds: settings.targetRounds,
      target_amount_duffs: settings.targetAmountDuffs.toString(),
      multi_session: settings.multiSession ? 1 : 0,
      parallel_sessions: settings.parallelSessions,
      denomination_cap: settings.denominationCap,
      denomination_goal: settings.denominationGoal,
      salt_hex: settings.saltHex,
      updated_at: settings.updatedAt,
    }
    await this.knex('coinjoin_settings')
      .insert(row)
      .onConflict('wallet_id')
      .merge([
        'enabled',
        'target_rounds',
        'target_amount_duffs',
        'multi_session',
        'parallel_sessions',
        'denomination_cap',
        'denomination_goal',
        'salt_hex',
        'updated_at',
      ])
    return settings
  }

  async getUtxoRounds(walletId: string): Promise<CoinJoinUtxoRound[]> {
    const rows = await this.knex<CoinJoinUtxoRoundRow>('coinjoin_utxo_rounds')
      .where({ wallet_id: walletId })
    return rows.map(utxoRoundFromRow)
  }

  async upsertUtxoRound(entry: CoinJoinUtxoRound): Promise<void> {
    await this.upsertUtxoRounds([entry])
  }

  async upsertUtxoRounds(entries: CoinJoinUtxoRound[]): Promise<void> {
    if (entries.length === 0) return
    const rows: CoinJoinUtxoRoundRow[] = entries.map(entry => ({
      wallet_id: entry.walletId,
      txid: entry.txid.toLowerCase(),
      vout: entry.vout,
      denomination_duffs: entry.denominationDuffs.toString(),
      rounds: entry.rounds,
      is_collateral: entry.isCollateral ? 1 : 0,
      updated_at: entry.updatedAt,
    }))
    for (const batch of chunk(rows, INSERT_CHUNK_SIZE)) {
      await this.knex('coinjoin_utxo_rounds')
        .insert(batch)
        .onConflict(['wallet_id', 'txid', 'vout'])
        .merge(['denomination_duffs', 'rounds', 'is_collateral', 'updated_at'])
    }
  }

  async deleteUtxoRounds(walletId: string, outpoints: Outpoint[]): Promise<void> {
    if (outpoints.length === 0) return
    await this.knex.transaction(async trx => {
      for (const outpoint of outpoints) {
        await trx('coinjoin_utxo_rounds')
          .where({ wallet_id: walletId, txid: outpoint.txid.toLowerCase(), vout: outpoint.vout })
          .delete()
      }
    })
  }
}
