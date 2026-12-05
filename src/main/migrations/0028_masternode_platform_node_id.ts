import type {Knex} from 'knex'

// DIP-28's platformNodeID is fixed by the node's ProRegTx, like its type and
// share table, so it is stored with the node for display while the list is
// unreachable.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('masternodes', table => {
    table.text('platform_node_id').nullable()
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('masternodes', table => {
    table.dropColumn('platform_node_id')
  })
}
