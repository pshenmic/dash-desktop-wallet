import type {Knex} from 'knex'
import {MasternodeCollateral} from '../types/Masternode'
import {sharesFromColumn, sharesToColumn} from '../utils/masternodes'

export class MasternodeDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  getCollaterals = async (walletId: string): Promise<MasternodeCollateral[]> => {
    const rows = await this.knex('masternodes')
      .select('pro_tx_hash', 'collateral_txid', 'collateral_vout', 'followed', 'type', 'is_shared', 'shares', 'platform_node_id')
      .where('wallet_id', walletId)
    return rows.map(row => ({proTxHash: row.pro_tx_hash, txid: row.collateral_txid, vout: row.collateral_vout, followed: Boolean(row.followed),
      type: row.type ?? null,
      isShared: row.is_shared == null ? null : Boolean(row.is_shared),
      shares: sharesFromColumn(row.shares),
      platformNodeId: row.platform_node_id ?? null}))
  }

  getFollowedProTxHashes = async (walletId: string): Promise<string[]> => {
    const rows = await this.knex('masternodes').select('pro_tx_hash').where({wallet_id: walletId, followed: true})
    return rows.map(({pro_tx_hash}) => pro_tx_hash)
  }

  // A node that left the list, or is no longer ours, goes with its collateral.
  replaceCollaterals = async (walletId: string, collaterals: MasternodeCollateral[]): Promise<void> => {
    await this.knex.transaction(async trx => {
      await trx('masternodes').where('wallet_id', walletId).delete()
      if (collaterals.length === 0) return
      await trx('masternodes').insert(collaterals.map(({proTxHash, txid, vout, followed, type, isShared, shares, platformNodeId}) => ({
        wallet_id: walletId,
        pro_tx_hash: proTxHash,
        collateral_txid: txid,
        collateral_vout: vout,
        followed,
        type,
        is_shared: isShared,
        shares: sharesToColumn(shares),
        platform_node_id: platformNodeId,
      })))
    })
  }
}
