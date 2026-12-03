import type {Knex} from 'knex'
import {ImportedMasternodeKey, MasternodeKeyChain, MasternodeKeys} from '../types/Masternode'

export class MasternodeKeyDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  getKeys = async (walletId: string): Promise<MasternodeKeys | null> => {
    const row = await this.knex('masternode_keys')
      .select('collateral_xpub', 'voting_xpub', 'owner_xpub', 'operator_public_key', 'operator_chain_code')
      .where('wallet_id', walletId)
      .first()
    if (row == null) return null

    return {
      collateralXpub: row.collateral_xpub,
      votingXpub: row.voting_xpub,
      ownerXpub: row.owner_xpub,
      operatorPublicKey: row.operator_public_key,
      operatorChainCode: row.operator_chain_code,
    }
  }

  hasKeys = async (walletId: string): Promise<boolean> => {
    return await this.knex('masternode_keys').where('wallet_id', walletId).first('wallet_id') != null
  }

  // Ignores a conflict: two concurrent backfills derive the same keys, and the
  // loser must not fail the password check that triggered it.
  saveKeys = async (walletId: string, keys: MasternodeKeys): Promise<void> => {
    await this.knex('masternode_keys')
      .insert({
        wallet_id: walletId,
        collateral_xpub: keys.collateralXpub,
        voting_xpub: keys.votingXpub,
        owner_xpub: keys.ownerXpub,
        operator_public_key: Buffer.from(keys.operatorPublicKey),
        operator_chain_code: Buffer.from(keys.operatorChainCode),
      })
      .onConflict('wallet_id')
      .ignore()
  }

  getImportedKeys = async (walletId: string): Promise<ImportedMasternodeKey[]> => {
    const rows = await this.knex('masternode_imported_keys')
      .select('role', 'public_key', 'encrypted_private_key')
      .where('wallet_id', walletId)
    return rows.map(({role, public_key, encrypted_private_key}) => ({
      role,
      publicKey: public_key,
      hasPrivateKey: encrypted_private_key != null,
    }))
  }

  // A null secret leaves an existing one alone: an owner or operator re-import
  // must not erase a voting secret stored under the same role and public key.
  saveImportedKey = async (
    walletId: string,
    {role, publicKey}: Pick<ImportedMasternodeKey, 'role' | 'publicKey'>,
    encryptedPrivateKey: string | null = null,
  ): Promise<void> => {
    const row = {wallet_id: walletId, role, public_key: publicKey, encrypted_private_key: encryptedPrivateKey}
    if (encryptedPrivateKey == null) {
      await this.knex('masternode_imported_keys')
        .insert(row)
        .onConflict(['wallet_id', 'role', 'public_key'])
        .ignore()
      return
    }
    await this.knex('masternode_imported_keys')
      .insert(row)
      .onConflict(['wallet_id', 'role', 'public_key'])
      .merge(['encrypted_private_key'])
  }

  getImportedKeySecret = async (walletId: string, role: MasternodeKeyChain, publicKey: string): Promise<string | null> => {
    const row = await this.knex('masternode_imported_keys')
      .select('encrypted_private_key')
      .where({wallet_id: walletId, role, public_key: publicKey})
      .first()
    return row?.encrypted_private_key ?? null
  }

  removeImportedKey = async (walletId: string, {role, publicKey}: ImportedMasternodeKey): Promise<void> => {
    await this.knex('masternode_imported_keys')
      .where({wallet_id: walletId, role, public_key: publicKey})
      .delete()
  }
}
