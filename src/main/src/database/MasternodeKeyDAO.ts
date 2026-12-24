import type {Knex} from 'knex'
import {ImportedMasternodeKey, MasternodeKeyChain, PlatformNodeKey} from '../types/Masternode'

export class MasternodeKeyDAO {
  knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  getPlatformNodeKeys = async (walletId: string): Promise<PlatformNodeKey[]> => {
    const rows = await this.knex('platform_node_keys')
      .select('key_index', 'public_key', 'encrypted_private_key', 'used')
      .where('wallet_id', walletId)
      .orderBy('key_index', 'asc')
    return rows.map(({key_index, public_key, encrypted_private_key, used}) => ({
      keyIndex: key_index,
      publicKey: public_key,
      encryptedPrivateKey: encrypted_private_key,
      used: Boolean(used),
    }))
  }

  getPlatformNodeKeyStats = async (walletId: string): Promise<{highest: number; unused: number}> => {
    const [highestRow, unusedRow] = await Promise.all([
      this.knex('platform_node_keys').where('wallet_id', walletId).max('key_index as highest').first(),
      this.knex('platform_node_keys').where({wallet_id: walletId, used: false}).count('* as unused').first(),
    ])
    return {
      highest: highestRow?.highest == null ? -1 : Number(highestRow.highest),
      unused: Number(unusedRow?.unused ?? 0),
    }
  }

  // Concurrent password checks derive the same indexes; the loser must not fail
  // the check that triggered the top-up.
  savePlatformNodeKeys = async (walletId: string, keys: PlatformNodeKey[]): Promise<void> => {
    if (keys.length === 0) return
    await this.knex('platform_node_keys')
      .insert(keys.map(({keyIndex, publicKey, encryptedPrivateKey}) => ({
        wallet_id: walletId,
        key_index: keyIndex,
        public_key: Buffer.from(publicKey),
        encrypted_private_key: encryptedPrivateKey,
      })))
      .onConflict(['wallet_id', 'key_index'])
      .ignore()
  }

  markPlatformNodeKeysUsed = async (walletId: string, keyIndexes: number[]): Promise<void> => {
    if (keyIndexes.length === 0) return
    await this.knex('platform_node_keys')
      .where('wallet_id', walletId)
      .whereIn('key_index', keyIndexes)
      .update({used: true})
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
