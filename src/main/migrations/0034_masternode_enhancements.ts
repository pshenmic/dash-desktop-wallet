import type {Knex} from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('watched_masternodes', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('pro_tx_hash').notNullable()
    table.text('label').nullable()
    table.integer('added_at').notNullable()
    table.primary(['wallet_id', 'pro_tx_hash'])
  })

  await knex.schema.createTable('masternode_withdrawals', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('id').notNullable()
    table.text('pro_tx_hash').notNullable()
    table.text('identity_id').notNullable()
    table.text('amount_credits').notNullable()
    table.text('destination_address').notNullable()
    table.text('status').notNullable()
    table.text('transition_hash').nullable()
    table.text('error').nullable()
    table.integer('created_at').notNullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'id'])
    table.index(['wallet_id', 'pro_tx_hash'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('masternode_withdrawals')
  await knex.schema.dropTableIfExists('watched_masternodes')
}
