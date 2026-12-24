import type {Knex} from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('transaction_notes', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('txid').notNullable()
    table.text('note').nullable()
    table.text('tax_category').nullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'txid'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('transaction_notes')
}
