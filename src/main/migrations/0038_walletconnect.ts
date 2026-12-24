import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('walletconnect_sessions', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('topic').notNullable()
    table.text('peer_name').notNullable()
    table.text('peer_url').notNullable().defaultTo('')
    table.text('peer_description').notNullable().defaultTo('')
    table.text('peer_icon').nullable()
    table.text('chains_json').notNullable()
    table.text('methods_json').notNullable()
    table.text('encrypted_session_blob').notNullable()
    table.integer('expiry').notNullable()
    table.integer('created_at').notNullable()
    table.primary(['wallet_id', 'topic'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('walletconnect_sessions')
}
