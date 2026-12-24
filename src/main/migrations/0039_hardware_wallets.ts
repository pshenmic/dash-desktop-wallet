import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('wallet', table => {
    table.text('device_type').nullable()
    table.text('device_fingerprint').nullable()
    table.boolean('is_watch_only').notNullable().defaultTo(false)
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('wallet', table => {
    table.dropColumn('device_type')
    table.dropColumn('device_fingerprint')
    table.dropColumn('is_watch_only')
  })
}
