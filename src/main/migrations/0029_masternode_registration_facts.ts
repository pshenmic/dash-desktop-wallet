import type {Knex} from 'knex'

// A ProRegTx fixes a node's type and share table, so they are kept with the
// collateral and shown while the next list has not answered.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('masternodes', table => {
    table.text('type').nullable()
    table.boolean('is_shared').nullable()
    table.text('shares').nullable()
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('masternodes', table => {
    table.dropColumn('shares')
    table.dropColumn('is_shared')
    table.dropColumn('type')
  })
}
