import type {Knex} from 'knex'
import {PROPOSAL_FEE_CONFIRMATIONS} from '../constants/governance'
import type {MyProposal, MyProposalRow, MyProposalUpdatePatch} from '../types/Governance'

const TABLE = 'my_proposals'

function fromRow(row: MyProposalRow): MyProposal {
  return {
    walletId: row.wallet_id,
    id: row.id,
    proposalHash: row.proposal_hash,
    name: row.name,
    url: row.url,
    paymentAddress: row.payment_address,
    paymentAmountDuffs: BigInt(row.payment_amount_duffs),
    paymentCount: row.payment_count,
    firstSuperblockHeight: row.first_superblock_height,
    startEpoch: row.start_epoch,
    endEpoch: row.end_epoch,
    collateralTxid: row.collateral_txid,
    govobjHex: row.govobj_hex,
    status: row.status,
    error: row.error,
    confirmations: 0,
    requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class ProposalDAO {
  constructor(private readonly knex: Knex) {}

  async listByWallet(walletId: string): Promise<MyProposal[]> {
    const rows = await this.knex<MyProposalRow>(TABLE)
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
    return rows.map(fromRow)
  }

  async getById(walletId: string, id: string): Promise<MyProposal | null> {
    const row = await this.knex<MyProposalRow>(TABLE)
      .where({wallet_id: walletId, id})
      .first()
    return row ? fromRow(row) : null
  }

  async getByHash(walletId: string, proposalHash: string): Promise<MyProposal | null> {
    const row = await this.knex<MyProposalRow>(TABLE)
      .where({wallet_id: walletId, proposal_hash: proposalHash})
      .first()
    return row ? fromRow(row) : null
  }

  async insert(proposal: Omit<MyProposal, 'confirmations' | 'requiredConfirmations'>): Promise<void> {
    await this.knex<MyProposalRow>(TABLE).insert({
      wallet_id: proposal.walletId,
      id: proposal.id,
      proposal_hash: proposal.proposalHash,
      name: proposal.name,
      url: proposal.url,
      payment_address: proposal.paymentAddress,
      payment_amount_duffs: proposal.paymentAmountDuffs.toString(),
      payment_count: proposal.paymentCount,
      first_superblock_height: proposal.firstSuperblockHeight,
      start_epoch: proposal.startEpoch,
      end_epoch: proposal.endEpoch,
      collateral_txid: proposal.collateralTxid,
      govobj_hex: proposal.govobjHex,
      status: proposal.status,
      error: proposal.error,
      created_at: proposal.createdAt,
      updated_at: proposal.updatedAt,
    })
  }

  async update(walletId: string, id: string, patch: MyProposalUpdatePatch): Promise<void> {
    const values: Partial<MyProposalRow> = {
      updated_at: patch.updatedAt ?? Math.floor(Date.now() / 1000),
    }
    if (patch.status !== undefined) values.status = patch.status
    if (patch.collateralTxid !== undefined) values.collateral_txid = patch.collateralTxid
    if (patch.govobjHex !== undefined) values.govobj_hex = patch.govobjHex
    if (patch.error !== undefined) values.error = patch.error
    await this.knex<MyProposalRow>(TABLE)
      .where({wallet_id: walletId, id})
      .update(values)
  }

  async delete(walletId: string, id: string): Promise<boolean> {
    const deleted = await this.knex<MyProposalRow>(TABLE)
      .where({wallet_id: walletId, id})
      .delete()
    return deleted > 0
  }
}
