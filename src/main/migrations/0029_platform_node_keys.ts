import type {Knex} from 'knex'

// Ed25519 has no public derivation, so the wallet stores the public half of
// each platform P2P key and keeps the private half encrypted under the seed.
// A wallet gets a batch at creation and more on later password checks.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('platform_node_keys', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.integer('key_index').notNullable()
    table.binary('public_key').notNullable()
    table.text('encrypted_private_key').notNullable()
    table.boolean('used').notNullable().defaultTo(false)
    table.primary(['wallet_id', 'key_index'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('platform_node_keys')
}
