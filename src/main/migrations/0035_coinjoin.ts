import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('coinjoin_settings', table => {
    table.text('wallet_id').primary().references('wallet_id').inTable('wallet')
    table.boolean('enabled').notNullable().defaultTo(false)
    table.integer('target_rounds').notNullable().defaultTo(4)
    table.text('target_amount_duffs').notNullable().defaultTo('100000000000')
    table.boolean('multi_session').notNullable().defaultTo(false)
    table.integer('parallel_sessions').notNullable().defaultTo(4)
    table.integer('denomination_cap').notNullable().defaultTo(300)
    table.integer('denomination_goal').notNullable().defaultTo(50)
    table.text('salt_hex').notNullable()
    table.integer('updated_at').notNullable()
  })

  await knex.schema.createTable('coinjoin_utxo_rounds', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('txid').notNullable()
    table.integer('vout').notNullable()
    table.text('denomination_duffs').notNullable()
    table.integer('rounds').notNullable()
    table.boolean('is_collateral').notNullable().defaultTo(false)
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'txid', 'vout'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('coinjoin_utxo_rounds')
  await knex.schema.dropTableIfExists('coinjoin_settings')
}
