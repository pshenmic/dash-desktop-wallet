import type {Knex} from 'knex'

// A request that locks incoming funds: every coin arriving on its address is
// locked as an outpoint, so one can be unlocked without lifting the rest.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('payment_requests', table => {
    table.boolean('lock_incoming').notNullable().defaultTo(false)
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('payment_requests', table => {
    table.dropColumn('lock_incoming')
  })
}
