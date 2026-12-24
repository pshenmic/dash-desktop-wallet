import type {Knex} from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('dex_orders', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('order_id').notNullable()
    table.text('provider').notNullable()
    table.text('direction').notNullable()
    table.text('from_asset').notNullable()
    table.text('from_chain').notNullable()
    table.text('to_asset').notNullable()
    table.text('to_chain').notNullable()
    table.text('deposit_address').notNullable()
    table.text('deposit_memo').nullable()
    table.text('refund_address').nullable()
    table.text('recipient_address').notNullable()
    table.text('amount_in').notNullable()
    table.text('expected_out').notNullable()
    table.text('actual_out').nullable()
    table.text('txid').nullable()
    table.text('outbound_tx_hash').nullable()
    table.text('explorer_url').nullable()
    table.text('refund_reason').nullable()
    table.text('status').notNullable()
    table.integer('expires_at').nullable()
    table.integer('created_at').notNullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'order_id'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('dex_orders')
}
