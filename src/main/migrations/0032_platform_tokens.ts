import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('watched_tokens', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('token_id').notNullable()
    table.text('contract_id').notNullable()
    table.integer('position').notNullable()
    table.text('name').notNullable()
    table.text('plural_name').notNullable()
    table.integer('decimals').notNullable()
    table.integer('keeps_transfer_history').notNullable().defaultTo(0)
    table.integer('transferable').notNullable().defaultTo(1)
    table.text('source').notNullable().defaultTo('added')
    table.integer('added_at').notNullable()
    table.primary(['wallet_id', 'token_id'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('watched_tokens')
}
