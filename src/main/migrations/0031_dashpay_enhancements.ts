import type {Knex} from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('dashpay_notifications', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('id').notNullable()
    table.text('identity_id').notNullable()
    table.text('kind').notNullable()
    table.text('title').notNullable()
    table.text('body').notNullable()
    table.text('counterparty_id').nullable()
    table.text('txid').nullable()
    table.integer('read_at').nullable()
    table.integer('created_at').notNullable()
    table.primary(['wallet_id', 'id'])
  })

  await knex.schema.createTable('app_connect_grants', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('id').notNullable()
    table.text('identity_id').notNullable()
    table.text('app_name').notNullable()
    table.text('origin').nullable()
    table.text('contract_id').nullable()
    table.text('key_ids_json').notNullable()
    table.text('status').notNullable()
    table.integer('created_at').notNullable()
    table.integer('revoked_at').nullable()
    table.primary(['wallet_id', 'id'])
  })

  await knex.schema.createTable('stashed_links', table => {
    table.text('network').notNullable()
    table.text('id').notNullable()
    table.text('kind').notNullable()
    table.text('encrypted_uri').notNullable()
    table.integer('stashed_at').notNullable()
    table.integer('expires_at').notNullable()
    table.primary(['network', 'id'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('stashed_links')
  await knex.schema.dropTableIfExists('app_connect_grants')
  await knex.schema.dropTableIfExists('dashpay_notifications')
}
