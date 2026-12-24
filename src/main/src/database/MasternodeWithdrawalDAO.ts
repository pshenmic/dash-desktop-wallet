import type {Knex} from 'knex'
import {MASTERNODE_WITHDRAWAL_STATUSES} from '../constants/masternodeEnhancements'
import type {
  MasternodeWithdrawal,
  MasternodeWithdrawalRow,
  MasternodeWithdrawalStatus,
} from '../types/MasternodeEnhancements'

const STATUS_SET = new Set<string>(MASTERNODE_WITHDRAWAL_STATUSES)

function normalizeStatus(status: string): MasternodeWithdrawalStatus {
  if (!STATUS_SET.has(status)) {
    throw new Error(`Invalid masternode withdrawal status: ${status}`)
  }
  return status as MasternodeWithdrawalStatus
}

function fromRow(row: MasternodeWithdrawalRow): MasternodeWithdrawal {
  return {
    walletId: row.wallet_id,
    id: row.id,
    proTxHash: row.pro_tx_hash,
    identityId: row.identity_id,
    amountCredits: BigInt(row.amount_credits),
    destinationAddress: row.destination_address,
    status: normalizeStatus(row.status),
    transitionHash: row.transition_hash,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class MasternodeWithdrawalDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  listByWallet = async (walletId: string, proTxHash?: string | null): Promise<MasternodeWithdrawal[]> => {
    const query = this.knex<MasternodeWithdrawalRow>('masternode_withdrawals')
      .select(
        'wallet_id',
        'id',
        'pro_tx_hash',
        'identity_id',
        'amount_credits',
        'destination_address',
        'status',
        'transition_hash',
        'error',
        'created_at',
        'updated_at',
      )
      .where('wallet_id', walletId)
    if (proTxHash != null && proTxHash.trim() !== '') {
      query.andWhere('pro_tx_hash', proTxHash.trim().toLowerCase())
    }
    const rows = await query.orderBy('created_at', 'desc')
    return rows.map(fromRow)
  }

  insert = async (record: MasternodeWithdrawal): Promise<MasternodeWithdrawal> => {
    const row: MasternodeWithdrawalRow = {
      wallet_id: record.walletId,
      id: record.id,
      pro_tx_hash: record.proTxHash.toLowerCase(),
      identity_id: record.identityId,
      amount_credits: record.amountCredits.toString(),
      destination_address: record.destinationAddress,
      status: normalizeStatus(record.status),
      transition_hash: record.transitionHash,
      error: record.error,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    }
    await this.knex('masternode_withdrawals').insert(row)
    return fromRow(row)
  }

  updateStatus = async (
    walletId: string,
    id: string,
    update: {
      status: MasternodeWithdrawalStatus
      transitionHash?: string | null
      error?: string | null
      updatedAt?: number
    },
  ): Promise<void> => {
    const updatedAt = update.updatedAt ?? Math.floor(Date.now() / 1000)
    await this.knex('masternode_withdrawals')
      .where({wallet_id: walletId, id})
      .update({
        status: normalizeStatus(update.status),
        ...(update.transitionHash !== undefined ? {transition_hash: update.transitionHash} : {}),
        ...(update.error !== undefined ? {error: update.error} : {}),
        updated_at: updatedAt,
      })
  }
}
