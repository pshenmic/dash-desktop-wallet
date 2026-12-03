import type {Knex} from 'knex'

// DIP-3 provider account keys, public, so masternode keys derive without the
// seed. A wallet has all five columns or none; one created before this
// migration gets them the next time the password is verified.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('wallet', table => {
    table.text('masternode_collateral_xpub').nullable()
    table.text('masternode_voting_xpub').nullable()
    table.text('masternode_owner_xpub').nullable()
    table.binary('masternode_operator_public_key').nullable()
    table.binary('masternode_operator_chain_code').nullable()
  })

  // Only the collateral of the wallet's masternodes: it must stay unspendable
  // while the list cannot be reached. Everything else is live network state.
  await knex.schema.createTable('masternodes', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('pro_tx_hash').notNullable()
    table.text('collateral_txid').notNullable()
    table.integer('collateral_vout').notNullable()
    // The p2p scan was rewound to this node's registration, so no payout change
    // before it was missed. Rows from rpc mode stay false and are rescanned once.
    table.boolean('followed').notNullable().defaultTo(false)
    // A ProRegTx fixes a node's type and share table, so they are kept with the
    // collateral and shown while the next list has not answered.
    table.text('type').nullable()
    table.boolean('is_shared').nullable()
    table.text('shares').nullable()
    table.primary(['wallet_id', 'pro_tx_hash'])
  })

  // Provider keys imported by private key, kept in the form the list is
  // searched by: the address for owner and voting, the hex public key for operator.
  await knex.schema.createTable('masternode_imported_keys', table => {
    table.text('wallet_id').notNullable().references('wallet_id').inTable('wallet')
    table.text('role').notNullable()
    table.text('public_key').notNullable()
    // A voting key imported for a shared node signs governance votes, so its secret
    // is kept encrypted under the wallet seed; the public identifier still drives
    // discovery. Owner and operator imports keep their secret too, for consent and
    // ProUpServTx signing.
    table.text('encrypted_private_key').nullable()
    table.primary(['wallet_id', 'role', 'public_key'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('masternode_imported_keys')
  await knex.schema.dropTableIfExists('masternodes')
  await knex.schema.alterTable('wallet', table => {
    table.dropColumn('masternode_operator_chain_code')
    table.dropColumn('masternode_operator_public_key')
    table.dropColumn('masternode_owner_xpub')
    table.dropColumn('masternode_voting_xpub')
    table.dropColumn('masternode_collateral_xpub')
  })
}
