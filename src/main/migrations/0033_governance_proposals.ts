import type {Knex} from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('my_proposals', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('id').notNullable()
    table.text('proposal_hash').notNullable()
    table.text('name').notNullable()
    table.text('url').notNullable()
    table.text('payment_address').notNullable()
    table.text('payment_amount_duffs').notNullable()
    table.integer('payment_count').notNullable()
    table.integer('first_superblock_height').notNullable()
    table.integer('start_epoch').notNullable()
    table.integer('end_epoch').notNullable()
    table.text('collateral_txid').nullable()
    table.text('govobj_hex').nullable()
    table.text('status').notNullable()
    table.text('error').nullable()
    table.integer('created_at').notNullable()
    table.integer('updated_at').notNullable()
    table.primary(['wallet_id', 'id'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('my_proposals')
}
