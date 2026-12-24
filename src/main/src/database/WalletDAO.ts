import {Wallet} from '../types/Wallet'
import {MasternodeKeys} from '../types/Masternode'
import {WALLET_SCOPED_TABLES} from '../constants/database'

function fromRow({wallet_id, label, network, encrypted_mnemonic, selected, platform_xpub, core_xpub, dashpay_xpub, device_type, device_fingerprint, is_watch_only}): Wallet {
  return {
    walletId: wallet_id,
    network,
    label,
    encryptedMnemonic: encrypted_mnemonic,
    selected: Boolean(selected),
    platformXpub: platform_xpub ?? null,
    coreXpub: core_xpub ?? null,
    dashPayXpub: dashpay_xpub ?? null,
    deviceType: device_type ?? null,
    deviceFingerprint: device_fingerprint ?? null,
    isWatchOnly: Boolean(is_watch_only),
  }
}

export class WalletDAO {
  knex

  constructor(knex) {
    this.knex = knex
  }

  saveWallet = async (mnemonic, walletId, network, label): Promise<void> => {
    await this.knex('wallet')
      .insert({
        network,
        label,
        encrypted_mnemonic: mnemonic,
        wallet_id: walletId
      })
  }

  saveHardwareWallet = async (params: {
    walletId: string
    network: string
    label: string | null
    coreXpub: string
    deviceType: 'trezor_one' | 'trezor_t'
    deviceFingerprint: string | null
  }): Promise<void> => {
    // Watch-only hardware wallets store no seed; the unique placeholder satisfies
    // wallet.encrypted_mnemonic's UNIQUE NOT NULL constraint without persisting secrets.
    const placeholder = `hw:${params.deviceType}:${params.deviceFingerprint ?? params.walletId}:${params.network}:${params.walletId}`
    await this.knex('wallet').insert({
      wallet_id: params.walletId,
      network: params.network,
      label: params.label,
      encrypted_mnemonic: placeholder,
      core_xpub: params.coreXpub,
      device_type: params.deviceType,
      device_fingerprint: params.deviceFingerprint,
      is_watch_only: true,
    })
  }

  getWalletById = async (walletId): Promise<Wallet | null> => {
    const rows = await this.knex('wallet')
      .select('encrypted_mnemonic', 'network', 'wallet_id', 'label', 'selected', 'platform_xpub', 'core_xpub', 'dashpay_xpub', 'device_type', 'device_fingerprint', 'is_watch_only')
      .where('wallet_id', walletId)
      .limit(1)

    if (rows.length === 0) {
      return null
    }

    const [row] = rows

    return fromRow(row)
  }

  getAllWallets = async (): Promise<Wallet[]> => {
    const rows = await this.knex('wallet')
      .select('encrypted_mnemonic', 'network', 'wallet_id', 'label', 'selected', 'platform_xpub', 'core_xpub', 'dashpay_xpub', 'device_type', 'device_fingerprint', 'is_watch_only')

    return rows.map(fromRow)
  }

  getSelectedWallet = async (): Promise<Wallet | null> => {
    const rows = await this.knex('wallet')
      .select('encrypted_mnemonic', 'network', 'wallet_id', 'label', 'selected', 'platform_xpub', 'core_xpub', 'dashpay_xpub', 'device_type', 'device_fingerprint', 'is_watch_only')
      .where('selected', true)
      .limit(1)

    if (rows.length === 0) {
      return null
    }

    return fromRow(rows[0])
  }

  setSelectedWallet = async (walletId: string): Promise<void> => {
    await this.knex('wallet')
      .where('selected', true)
      .update({selected: false})

    const result = await this.knex('wallet')
      .update({selected: true})
      .where('wallet_id', walletId)

    if (result === 0) {
      throw new Error('Wallet for select not found. No selected wallet at this moment')
    }
  }

  // How far into the pool this wallet has trial-decrypted. Decoding always runs
  // as a prefix, so one cursor replaces a per-note flag.
  getShieldedDecodedCount = async (walletId: string): Promise<number> => {
    const rows = await this.knex('wallet')
      .select('shielded_decoded_count')
      .where('wallet_id', walletId)
      .limit(1)

    if (rows.length === 0) {
      return 0
    }

    return rows[0].shielded_decoded_count ?? 0
  }

  setShieldedDecodedCount = async (walletId: string, count: number): Promise<void> => {
    await this.knex('wallet')
      .update({shielded_decoded_count: count})
      .where('wallet_id', walletId)
  }

  // Legacy: how many platform addresses were revealed before they became rows.
  // Read once per wallet, by PlatformAddressService.seedLegacyWindow.
  getPlatformAddressCount = async (walletId: string): Promise<number> => {
    const rows = await this.knex('wallet')
      .select('platform_address_count')
      .where('wallet_id', walletId)
      .limit(1)

    if (rows.length === 0) {
      return 20
    }

    return rows[0].platform_address_count ?? 20
  }

  updateEncryptedMnemonic = async (walletId: string, encryptedMnemonic: string): Promise<void> => {
    await this.knex('wallet')
      .update({encrypted_mnemonic: encryptedMnemonic})
      .where('wallet_id', walletId)
  }

  setPlatformXpub = async (walletId: string, platformXpub: string): Promise<void> => {
    await this.knex('wallet')
      .update({platform_xpub: platformXpub})
      .where('wallet_id', walletId)
  }

  setDashPayXpub = async (walletId: string, dashPayXpub: string): Promise<void> => {
    await this.knex('wallet')
      .update({dashpay_xpub: dashPayXpub})
      .where('wallet_id', walletId)
  }

  setCoreXpub = async (walletId: string, coreXpub: string): Promise<void> => {
    await this.knex('wallet')
      .update({core_xpub: coreXpub})
      .where('wallet_id', walletId)
  }

  // The five columns are written together, so one tells whether the wallet has them.
  hasMasternodeKeys = async (walletId: string): Promise<boolean> => {
    const row = await this.knex('wallet')
      .select('masternode_collateral_xpub')
      .where('wallet_id', walletId)
      .first()
    return row?.masternode_collateral_xpub != null
  }

  getMasternodeKeys = async (walletId: string): Promise<MasternodeKeys | null> => {
    const row = await this.knex('wallet')
      .select('masternode_collateral_xpub', 'masternode_voting_xpub', 'masternode_owner_xpub', 'masternode_operator_public_key', 'masternode_operator_chain_code')
      .where('wallet_id', walletId)
      .first()
    if (row?.masternode_collateral_xpub == null) return null

    return {
      collateralXpub: row.masternode_collateral_xpub,
      votingXpub: row.masternode_voting_xpub,
      ownerXpub: row.masternode_owner_xpub,
      operatorPublicKey: row.masternode_operator_public_key,
      operatorChainCode: row.masternode_operator_chain_code,
    }
  }

  saveMasternodeKeys = async (walletId: string, keys: MasternodeKeys): Promise<void> => {
    await this.knex('wallet')
      .update({
        masternode_collateral_xpub: keys.collateralXpub,
        masternode_voting_xpub: keys.votingXpub,
        masternode_owner_xpub: keys.ownerXpub,
        masternode_operator_public_key: Buffer.from(keys.operatorPublicKey),
        masternode_operator_chain_code: Buffer.from(keys.operatorChainCode),
      })
      .where('wallet_id', walletId)
  }

  updateLabel = async (walletId: string, label: string | null): Promise<void> => {
    const result = await this.knex('wallet')
      .update({label})
      .where('wallet_id', walletId)

    if (result === 0) {
      throw new Error('Wallet not found')
    }
  }

  getWalletsByNetwork = async (network): Promise<Wallet[]> => {
    const rows = await this.knex('wallet')
      .select('encrypted_mnemonic', 'network', 'wallet_id', 'label', 'selected', 'platform_xpub', 'core_xpub', 'dashpay_xpub', 'device_type', 'device_fingerprint', 'is_watch_only')
      .where('network', network)

    return rows.map(fromRow)
  }

  deleteWallet = async (walletId: string): Promise<void> => {
    await this.knex.transaction(async trx => {
      const target = await trx('wallet')
        .select('selected')
        .where('wallet_id', walletId)
        .first()
      const wasSelected = Boolean(target?.selected)

      for (const table of WALLET_SCOPED_TABLES) {
        await trx(table).delete().where('wallet_id', walletId)
      }

      await trx('wallet')
        .delete()
        .where('wallet_id', walletId)

      if (wasSelected) {
        const survivor = await trx('wallet')
          .select('wallet_id')
          .first()

        if (survivor != null) {
          await trx('wallet')
            .where('wallet_id', survivor.wallet_id)
            .update({selected: true})
        }
      }
    })
  }
}
