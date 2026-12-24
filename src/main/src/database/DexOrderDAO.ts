import type {Knex} from 'knex'
import type {DexDirection, DexOrder, DexOrderPatch, DexOrderRow, DexOrderStatus, DexProvider} from '../types/Dex'

function fromRow(row: DexOrderRow): DexOrder {
  return {
    walletId: row.wallet_id,
    orderId: row.order_id,
    provider: row.provider as DexProvider,
    direction: row.direction as DexDirection,
    fromAsset: row.from_asset,
    fromChain: row.from_chain,
    toAsset: row.to_asset,
    toChain: row.to_chain,
    depositAddress: row.deposit_address,
    depositMemo: row.deposit_memo,
    refundAddress: row.refund_address,
    recipientAddress: row.recipient_address,
    amountIn: row.amount_in,
    expectedOut: row.expected_out,
    actualOut: row.actual_out,
    txid: row.txid,
    outboundTxHash: row.outbound_tx_hash,
    explorerUrl: row.explorer_url,
    refundReason: row.refund_reason,
    status: row.status as DexOrderStatus,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toRow(order: DexOrder): DexOrderRow {
  return {
    wallet_id: order.walletId,
    order_id: order.orderId,
    provider: order.provider,
    direction: order.direction,
    from_asset: order.fromAsset,
    from_chain: order.fromChain,
    to_asset: order.toAsset,
    to_chain: order.toChain,
    deposit_address: order.depositAddress,
    deposit_memo: order.depositMemo,
    refund_address: order.refundAddress,
    recipient_address: order.recipientAddress,
    amount_in: order.amountIn,
    expected_out: order.expectedOut,
    actual_out: order.actualOut,
    txid: order.txid,
    outbound_tx_hash: order.outboundTxHash,
    explorer_url: order.explorerUrl,
    refund_reason: order.refundReason,
    status: order.status,
    expires_at: order.expiresAt,
    created_at: order.createdAt,
    updated_at: order.updatedAt,
  }
}

export class DexOrderDAO {
  private readonly knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  listByWallet = async (walletId: string): Promise<DexOrder[]> => {
    const rows = await this.knex<DexOrderRow>('dex_orders')
      .where('wallet_id', walletId)
      .orderBy('created_at', 'desc')
      .orderBy('updated_at', 'desc')
    return rows.map(fromRow)
  }

  getById = async (walletId: string, orderId: string): Promise<DexOrder | null> => {
    const row = await this.knex<DexOrderRow>('dex_orders')
      .where({ wallet_id: walletId, order_id: orderId })
      .first()
    return row ? fromRow(row) : null
  }

  upsert = async (order: DexOrder): Promise<DexOrder> => {
    const row = toRow(order)
    await this.knex('dex_orders')
      .insert(row)
      .onConflict(['wallet_id', 'order_id'])
      .merge({
        deposit_address: row.deposit_address,
        deposit_memo: row.deposit_memo,
        refund_address: row.refund_address,
        recipient_address: row.recipient_address,
        amount_in: row.amount_in,
        expected_out: row.expected_out,
        actual_out: row.actual_out,
        txid: row.txid,
        outbound_tx_hash: row.outbound_tx_hash,
        explorer_url: row.explorer_url,
        refund_reason: row.refund_reason,
        status: row.status,
        expires_at: row.expires_at,
        updated_at: row.updated_at,
      })
    return fromRow(row)
  }

  updateStatus = async (walletId: string, orderId: string, patch: DexOrderPatch): Promise<DexOrder | null> => {
    const updates: Partial<DexOrderRow> = {
      updated_at: patch.updatedAt ?? Math.floor(Date.now() / 1000),
    }
    if (patch.status !== undefined) updates.status = patch.status
    if (patch.actualOut !== undefined) updates.actual_out = patch.actualOut
    if (patch.txid !== undefined) updates.txid = patch.txid
    if (patch.outboundTxHash !== undefined) updates.outbound_tx_hash = patch.outboundTxHash
    if (patch.explorerUrl !== undefined) updates.explorer_url = patch.explorerUrl
    if (patch.refundReason !== undefined) updates.refund_reason = patch.refundReason

    await this.knex('dex_orders')
      .where({ wallet_id: walletId, order_id: orderId })
      .update(updates)
    return this.getById(walletId, orderId)
  }

  delete = async (walletId: string, orderId: string): Promise<void> => {
    await this.knex('dex_orders')
      .where({ wallet_id: walletId, order_id: orderId })
      .delete()
  }
}
