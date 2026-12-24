import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('gift_card_accounts', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('provider').notNullable()
    table.text('email').notNullable()
    table.text('encrypted_tokens').notNullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'provider'])
  })

  await knex.schema.createTable('gift_card_orders', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('order_id').notNullable()
    table.text('provider').notNullable()
    table.text('merchant_id').notNullable()
    table.text('merchant_name').notNullable()
    table.integer('face_cents').notNullable()
    table.text('currency').notNullable()
    table.text('dash_duffs').notNullable()
    table.integer('discount_bps').notNullable()
    table.text('txid').nullable()
    table.text('status').notNullable()
    table.text('encrypted_redemption').nullable()
    table.integer('created_at').notNullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'provider', 'order_id'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('gift_card_orders')
  await knex.schema.dropTableIfExists('gift_card_accounts')
}
