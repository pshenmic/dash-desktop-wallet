import {bls, PrivateKey, Script, Transaction, TransactionType, utils as sdkUtils} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {ProDisTx} from 'dash-core-sdk/src/types/ExtraPayload/ProDisTx.js'
import {HDKey} from '@scure/bip32'
import {AddressDAO} from '../../database/AddressDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {MasternodeDAO} from '../../database/MasternodeDAO'
import {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {MasternodeIdentityDAO} from '../../database/MasternodeIdentityDAO'
import {WatchedMasternodeDAO} from '../../database/WatchedMasternodeDAO'
import {TransactionDAO} from '../../database/TransactionDAO'
import {WalletProvider} from '../../providers/WalletProvider'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {MASTERNODE_KEY_CHAINS, MASTERNODE_KEY_MAX_INDEX, MASTERNODE_KEY_WINDOW, MASTERNODE_WALKED_CHAINS, HD_VERSIONS} from '../../constants/addresses'
import {
  DUST_THRESHOLD_DUFFS,
  EMPTY_COMPACT_SIGNATURE_HEX,
  MASTERNODE_TYPE_CODE, PRO_DIS_TX_VERSION,
  PROTX_VERSION,
  REVOCATION_REASON_CODE,
  SHARED_REGISTRATION_NO_PENALTY_WARNING,
  UNKNOWN_MASTERNODE_STATUS,
  UNKNOWN_MASTERNODE_TYPE,
} from '../../constants/chain'
import {
  STANDBY_BUNDLE_KIND,
  STANDBY_BUNDLE_VERSION,
} from '../../constants/masternodeEnhancements'
import {MIN_RELAY_FEE_DUFFS} from '../../constants/fee/core'
import {Preferences} from '../../preferences'
import {
  ImportedMasternodeKey,
  Masternode,
  MasternodeCollateral,
  MasternodeKeyChain,
  MasternodeKeyFilter,
  MasternodeKeys,
  MasternodeRegistrarUpdate,
  MasternodeRegistration,
  MasternodeRegistrationPlan,
  MasternodeRegistrationPreview,
  MasternodeRegistrationResult,
  MasternodeServiceUpdate,
  MasternodeUpdateResult,
  NetworkMasternode,
  OperatorKeyChoice,
  OwnedCollateral,
  ParsedMasternodeRegistration,
  ProviderTxContext,
  ProviderTxPlan,
  RevocationReason,
  SharedRegistrationFundingInput,
  SharedRegistrationFundingPreview,
  SharedRegistrationPreview,
  SharedRegistrationConsentResult,
  SharedRegistrationBase,
  SharedRegistrationSignature,
} from '../../types/Masternode'
import {
  MasternodeKeyRotationPreview,
  SharedStandbyBroadcastResult,
  SharedStandbyBundle,
  SharedStandbyCreateResult,
  SharedStandbyFileInspection,
  StandbyDissolveVariant,
  WatchedMasternode,
} from '../../types/MasternodeEnhancements'
import {
  chooseStandbyVariant,
  computeKeyRotationDiff,
  normalizeProTxHash,
  parseStandbyBundle,
  serializeStandbyBundle,
  standbyBundleFileName,
} from '../../utils/masternodeWithdrawAll'
import {ProviderTxSigner, TransferInput, TransferInputSelection} from '../../types/CoreTransaction'
import {UTXO} from '../../types/UTXO'
import {memoryWindowStore, runAddressWindow} from '../../utils/addressWindow'
import {coreFeeDuffsFor} from '../../utils/coreFeeRate'
import {derivePath256} from '../../utils/dashPayKeys'
import {platformNodeId} from '../../utils/platformNodeKeys'
import {masternodeKeyDeriver, masternodePublicKey, masternodeAccountPath, ownerScanLimit, requireBasicOperatorKey} from '../../utils/masternodeKeys'
import {masternodeIdentityRows} from '../../utils/masternodeIdentities'
import {
  carriesKey,
  collateralsToStore,
  collateralUtxos,
  existingMasternodes,
  localSharedRegistrations,
  masternodeFilterValues,
  matchMasternodeKeys,
  nodeKeyValues,
  operatedNode,
  ownedCollaterals,
  ownedMasternodes,
  ownerNode,
  requireCollateral,
  requirePayout,
  revocableNode,
  storedMasternodes,
  unmatchedImportedKeys,
  unusedKeyIndex,
  withoutCollaterals,
} from '../../utils/masternodes'
import {
  requireProTxHash,
  requireRegistrationFields,
  requireServiceUpdate,
  serviceAddressParts,
} from '../../utils/providerTx'
import {addressPaths, selectTransferInputs} from '../../utils/transferInputs'
import {coreChangeAndFee, coreInputEntries} from '../../utils/transactionPreview'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {CoreTransactionService} from './CoreTransactionService'
import {WalletSyncService} from './WalletSyncService'
import {requireWallet} from '../../utils/requireWallet'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import createCoreClient from 'dash-core-sdk/src/createCoreClient.js'
import {decryptImportedKey, encryptImportedKey} from '../../utils/importedKeyEncryption'
import {
  sharedDissolveSigner,
  sharedRegistrationCollateralDuffs,
  sharedRegistrationConsentSigner,
  sharedRegistrationShares,
  signSharedDissolve,
  signSharedRegistrationConsent,
  unilateralDissolveOutputs,
} from '../../utils/sharedMasternodeSigning'
import {EVONODE_STATUS_REFRESH_MS, EVONODE_STATUS_TIMEOUT_MS, PLATFORM_NODE_HISTORY_TTL_MS} from '../../constants/dapi'
import {Network} from '../../types/Network'
import {coreSDK} from '../../utils/coreSDK'
import {Logger} from '../../utils/logger'

const log = new Logger('masternodes')

export class MasternodeService {
  private walletDAO: WalletDAO
  private masternodeKeyDAO: MasternodeKeyDAO
  private masternodeDAO: MasternodeDAO
  private masternodeIdentityDAO: MasternodeIdentityDAO
  private watchedMasternodeDAO?: WatchedMasternodeDAO
  private transactionDAO: TransactionDAO
  private providers: WalletProviderFactory
  private addressDAO: AddressDAO
  private coreTransactionService: CoreTransactionService
  private walletSyncService: WalletSyncService
  private preferences: Preferences
  // Live network state, so only the last run's answer is kept, in memory.
  private listed = new Map<string, Masternode[]>()
  // When discovery first found each node, which a list must postdate to drop it.
  private firstSeen = new Map<string, number>()
  // Registrations still in the mempool: their identity rows must survive passes
  // that do not carry the node yet.
  private pendingIdentities = new Map<string, Set<string>>()
  // A preview may run several times in a row; the wallet history a platform
  // node id check walks is cached for a short while.
  private platformNodeIdsCache = new Map<string, {ids: Set<string>; at: number}>()
  // One run per wallet: a tick, a new list and a key change can all ask at once.
  private discoveryInflight = new Map<string, Promise<void>>()
  // Wallet ids are random, never reused, so a deleted one can stay here. A run
  // that started before the delete must not publish its answer after it.
  private deletedWallets = new Set<string>()
  // The PoSe score each evonode last reported over DAPI, with when it reported
  // it: a p2p list carries none, so a fresh check is an HTTPS request per node.
  private evonodeScores = new Map<string, {checkedAt: number; score: number | null}>()

  constructor(
    walletDAO: WalletDAO,
    masternodeKeyDAO: MasternodeKeyDAO,
    masternodeDAO: MasternodeDAO,
    masternodeIdentityDAO: MasternodeIdentityDAO,
    transactionDAO: TransactionDAO,
    providers: WalletProviderFactory,
    addressDAO: AddressDAO,
    coreTransactionService: CoreTransactionService,
    walletSyncService: WalletSyncService,
    preferences: Preferences,
    watchedMasternodeDAO?: WatchedMasternodeDAO,
  ) {
    this.walletDAO = walletDAO
    this.masternodeKeyDAO = masternodeKeyDAO
    this.masternodeDAO = masternodeDAO
    this.masternodeIdentityDAO = masternodeIdentityDAO
    this.watchedMasternodeDAO = watchedMasternodeDAO
    this.transactionDAO = transactionDAO
    this.providers = providers
    this.addressDAO = addressDAO
    this.coreTransactionService = coreTransactionService
    this.walletSyncService = walletSyncService
    this.preferences = preferences
  }

  // null until the first discovery run since startup has answered.
  // Excludes watch-only entries so signing/voting only ever sees owned nodes.
  async getMasternodes(walletId: string): Promise<Masternode[] | null> {
    const listed = this.listed.get(walletId)
    return listed == null ? null : listed.filter(node => node.isWatchOnly !== true)
  }

  // What the screen reads: this run's list once it has one, otherwise the rows a
  // previous run stored, with the network fields still unknown. A vote or an
  // update reads the discovery answer instead, so a stored row never signs.
  async getMasternodesForDisplay(walletId: string): Promise<Masternode[] | null> {
    const watched = this.watchedMasternodeDAO ? await this.watchedMasternodeDAO.listByWallet(walletId) : []
    const watchedByHash = new Map(watched.map(row => [row.proTxHash.toLowerCase(), row]))
    const listed = this.listed.get(walletId)
    const base = listed != null
      ? listed
      : (() => {
          return null
        })()
    const resolvedBase = base ?? await (async () => {
      const stored = await this.masternodeDAO.getCollaterals(walletId)
      return stored.length > 0 ? storedMasternodes(stored) : null
    })()

    if (resolvedBase == null && watched.length === 0) return null
    const merged = (resolvedBase ?? []).map(node => {
      const watch = watchedByHash.get(node.proTxHash.toLowerCase())
      if (watch == null) return node
      return {...node, watchLabel: node.watchLabel ?? watch.label}
    })
    const present = new Set(merged.map(node => node.proTxHash.toLowerCase()))
    for (const row of watched) {
      if (present.has(row.proTxHash.toLowerCase())) continue
      merged.push(this.placeholderWatchedMasternode(row))
    }
    return merged
  }

  private placeholderWatchedMasternode(row: WatchedMasternode): Masternode {
    return {
      proTxHash: row.proTxHash,
      type: UNKNOWN_MASTERNODE_TYPE,
      status: UNKNOWN_MASTERNODE_STATUS,
      posePenaltyScore: null,
      collateralTxid: null,
      collateralVout: null,
      collateralAddress: null,
      serviceAddress: null,
      payeeAddress: null,
      ownerAddress: null,
      votingAddress: '',
      operatorPublicKey: '',
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
      lastPaidBlock: null,
      lastPaidTime: null,
      registeredHeight: null,
      isShared: false,
      shares: null,
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: [],
      importedSigningRoles: [],
      isWatchOnly: true,
      watchLabel: row.label,
    }
  }

  async addWatchedMasternode(walletId: string, proTxHash: string, label?: string | null): Promise<WatchedMasternode> {
    if (!this.watchedMasternodeDAO) throw new Error('Watched masternode storage is not initialized')
    await requireWallet(this.walletDAO, walletId)
    const normalized = normalizeProTxHash(proTxHash)
    const saved = await this.watchedMasternodeDAO.upsert(walletId, normalized, label)
    log.info(`wallet ${walletId}: watching masternode ${normalized}`)
    void this.rediscover(walletId).catch(err => log.warn(`wallet ${walletId}: rediscover after watch failed:`, err))
    return saved
  }

  async removeWatchedMasternode(walletId: string, proTxHash: string): Promise<void> {
    if (!this.watchedMasternodeDAO) throw new Error('Watched masternode storage is not initialized')
    await requireWallet(this.walletDAO, walletId)
    const normalized = normalizeProTxHash(proTxHash)
    await this.watchedMasternodeDAO.remove(walletId, normalized)
    const current = this.listed.get(walletId)
    if (current != null) {
      this.listed.set(walletId, current.filter(node => !(node.isWatchOnly === true && node.proTxHash.toLowerCase() === normalized))
        .map(node => node.proTxHash.toLowerCase() === normalized ? {...node, watchLabel: null} : node))
    }
    log.info(`wallet ${walletId}: stopped watching masternode ${normalized}`)
    void this.rediscover(walletId).catch(err => log.warn(`wallet ${walletId}: rediscover after unwatch failed:`, err))
  }

  async getWatchedMasternodes(walletId: string): Promise<WatchedMasternode[]> {
    if (!this.watchedMasternodeDAO) return []
    return this.watchedMasternodeDAO.listByWallet(walletId)
  }

  // From the stored rows, so a list outage still answers what sends must not spend.
  async getCollaterals(walletId: string): Promise<OwnedCollateral[]> {
    return ownedCollaterals(await this.masternodeDAO.getCollaterals(walletId), this.listed.get(walletId) ?? [])
  }

  async getImportedKeys(walletId: string): Promise<ImportedMasternodeKey[]> {
    return this.masternodeKeyDAO.getImportedKeys(walletId)
  }

  // A masternode key or a share owner may sit on any address this wallet owns,
  // not only on a masternode chain, so signing resolves keys from this map.
  async getOwnedAddressPaths(walletId: string): Promise<Map<string, string>> {
    return addressPaths(await this.addressDAO.getAddressesByWalletId(walletId))
  }

  // The private key behind one of this wallet's Core keys, by its public key. A
  // masternode owner identity signs with its payout key, which is such a key.
  async identityKeyFor(walletId: string, publicKey: Uint8Array, seed: Uint8Array): Promise<Uint8Array | null> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const address = sdkUtils.publicKeyHashToAddress(sdkUtils.SHA256RIPEMD160(publicKey), network)
    const [grouped, imported] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(walletId),
      this.masternodeKeyDAO.getImportedKeys(walletId),
    ])

    const path = addressPaths(grouped).get(address)
    if (path != null) {
      const derived = derivePath256(HDKey.fromMasterSeed(seed, HD_VERSIONS[network]), path).privateKey
      if (derived == null) throw new Error(`Failed to derive the key for ${address}`)
      return PrivateKey.fromBytes(derived, network, true).bytes()
    }

    const importedKey = imported.find(key =>
      key.hasPrivateKey && (key.role === 'owner' || key.role === 'voting') && key.publicKey === address)
    if (importedKey != null) {
      const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, importedKey.role, address)
      if (secret == null) throw new Error(`Failed to decrypt the key for ${address}`)
      return PrivateKey.fromWIF(decryptImportedKey(secret, seed)).bytes()
    }

    const used = (this.listed.get(walletId) ?? []).flatMap(node => [
      ...(node.ownerKeyIndex == null ? [] : [node.ownerKeyIndex]),
      ...(node.shares ?? []).flatMap(share => share.keyIndex == null ? [] : [share.keyIndex]),
    ])
    const account = HDKey.fromMasterSeed(seed, HD_VERSIONS[network]).derive(masternodeAccountPath(network, 'owner'))
    // shortcut: only the owner-chain discovery gap is scanned; a payout key past
    // it is treated as not ours, so widen this if payouts ever move further.
    for (let index = 0; index <= ownerScanLimit(used); index++) {
      const child = account.deriveChild(index)
      if (child.privateKey == null) continue
      const key = PrivateKey.fromBytes(child.privateKey, network, true)
      if (key.getAddress() === address) return key.bytes()
    }

    return null
  }

  // Kept even when no node carries it yet, so a later registration is found.
  // Answers the listed nodes that carry it, or null while no list has arrived to
  // search — p2p before its first proven list — which is not "none". The secret
  // is encrypted under the seed, so the key can sign later.
  async importKey(walletId: string, role: MasternodeKeyChain, privateKey: string, password?: string): Promise<Masternode[] | null> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const secret = privateKey.trim()
    const key = this.keyFromSecret(role, secret, wallet.network)
    const encryptedPrivateKey = await this.encryptImportedSecret(walletId, secret, password)

    await this.masternodeKeyDAO.saveImportedKey(walletId, key, encryptedPrivateKey)

    log.info(`wallet ${walletId}: imported a ${role} key`)
    await this.rediscover(walletId)

    return this.listed.get(walletId)?.filter(node => carriesKey(node, key)) ?? null
  }

  // Reads the list without storing the key, so an import can show what it is
  // first. Null while no list has arrived to search, which is not "no node".
  async checkKey(walletId: string, role: MasternodeKeyChain, privateKey: string): Promise<NetworkMasternode[] | null> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const {publicKey} = this.keyFromSecret(role, privateKey.trim(), wallet.network)
    const provider = this.providers.forWallet(walletId, wallet.network)
    return provider.getMasternodes(role, masternodeFilterValues(role, publicKey))
  }

  async getImportedKeySecret(walletId: string, role: MasternodeKeyChain, publicKey: string): Promise<string | null> {
    return this.masternodeKeyDAO.getImportedKeySecret(walletId, role, publicKey)
  }

  // Imported keys no listed node carries, surfaced so the user can remove stale
  // keys. Null while no list has arrived — not "all unmatched". A run in flight
  // answers shortly, and holding the panel for its requests buys nothing.
  async getUnmatchedImportedKeys(walletId: string): Promise<ImportedMasternodeKey[] | null> {
    if (!this.listed.has(walletId) && !this.discoveryInflight.has(walletId)) await this.discover(walletId)
    const listed = this.listed.get(walletId)
    if (listed == null) return null
    return unmatchedImportedKeys(await this.masternodeKeyDAO.getImportedKeys(walletId), listed.filter(node => node.isWatchOnly !== true))
  }

  // What this wallet can contribute to a shared registration prepared elsewhere:
  // the shares whose owner key it holds and the funding inputs it owns. Nothing
  // is signed here, so it can run before the password prompt.
  async previewSharedRegistration(walletId: string, txHex: string): Promise<SharedRegistrationFundingPreview> {
    const base = await this.sharedRegistrationBase(walletId, txHex)
    return this.sharedRegistrationFundingPreview(base, await this.sharedRegistrationFunding(walletId, base.tx, base.network))
  }

  // Participant-side consent: sign the preparation's consent digest with every
  // share owner key this wallet holds. The coordinator combines these into
  // joinSigs before any funding input is signed.
  async signSharedRegistrationConsent(walletId: string, txHex: string, password: string): Promise<SharedRegistrationConsentResult> {
    const {tx, network, shares, keys, ownerIndexes, ownedPaths, importedOwners, signableShares} = await this.sharedRegistrationBase(walletId, txHex)
    if (signableShares.length === 0) {
      throw new Error('This wallet holds no share owner key for this registration')
    }

    const signatures: SharedRegistrationSignature[] = []

    await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const root = HDKey.fromMasterSeed(seed, HD_VERSIONS[network])
      const ownerAccount = keys == null ? null : root.derive(masternodeAccountPath(network, 'owner'))
      for (const share of shares) {
        let key: PrivateKey | null = null
        if (importedOwners.has(share.ownerAddress)) {
          const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, 'owner', share.ownerAddress)
          if (secret == null) continue
          key = PrivateKey.fromWIF(decryptImportedKey(secret, seed))
        } else {
          const index = ownerIndexes.get(share.ownerAddress)
          const path = ownedPaths.get(share.ownerAddress)
          const privateKey = index != null && ownerAccount != null
            ? ownerAccount.deriveChild(index).privateKey
            : path == null ? null : derivePath256(root, path).privateKey
          if (privateKey == null) continue
          key = PrivateKey.fromBytes(privateKey, network, true)
        }
        const signature = signSharedRegistrationConsent(tx, key)
        const signer = sharedRegistrationConsentSigner(tx, signature, network)
        if (signer !== share.ownerAddress) {
          throw new Error(`Consent for share ${share.index} recovers to ${signer}, not ${share.ownerAddress}`)
        }
        signatures.push({shareIndex: share.index, signature})
      }
    })

    log.info(`wallet ${walletId}: shared registration consent signed ${signatures.length} share(s)`)
    return {
      preview: this.sharedRegistrationPreview({tx, shares, signableShares, network}),
      signatures,
    }
  }

  private async sharedRegistrationBase(walletId: string, txHex: string): Promise<SharedRegistrationBase> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const tx = Transaction.fromHex(txHex)
    const shares = sharedRegistrationShares(tx, wallet.network)
    sharedRegistrationCollateralDuffs(tx, shares)
    const [keys, imported, grouped] = await Promise.all([
      this.walletDAO.getMasternodeKeys(walletId),
      this.masternodeKeyDAO.getImportedKeys(walletId),
      this.addressDAO.getAddressesByWalletId(walletId),
    ])
    const ownerIndexes = this.ownerIndexes(walletId, keys, wallet.network)
    // A share owner is any address the member names, so every address this wallet
    // owns can consent, not just those on the masternode owner chain.
    const ownedPaths = addressPaths(grouped)
    const importedOwners = new Set(imported
      .filter(({role, hasPrivateKey}) => role === 'owner' && hasPrivateKey)
      .map(({publicKey}) => publicKey))
    const signableShares = shares
      .filter(share => importedOwners.has(share.ownerAddress) || ownerIndexes.has(share.ownerAddress) || ownedPaths.has(share.ownerAddress))
      .map(({index}) => index)
    return {tx, network: wallet.network, shares, keys, imported, ownerIndexes, ownedPaths, importedOwners, signableShares}
  }

  private async sharedRegistrationFunding(walletId: string, tx: Transaction, network: Network): Promise<SharedRegistrationFundingInput[]> {
    const provider = this.providers.forWallet(walletId, network)
    await provider.ensureReady()
    const [utxos, grouped, imported] = await Promise.all([
      provider.getWalletUtxos(),
      this.addressDAO.getAddressesByWalletId(walletId),
      this.masternodeKeyDAO.getImportedKeys(walletId),
    ])
    const paths = addressPaths(grouped)
    const byOutpoint = new Map(utxos.map(utxo => [`${utxo.txId}:${utxo.vOut}`, utxo]))
    const importedAddresses = new Set(imported
      .filter(key => (key.role === 'owner' || key.role === 'voting') && key.hasPrivateKey)
      .map(key => key.publicKey))

    const sources: SharedRegistrationFundingInput[] = []
    const unresolved: Array<{input: Transaction['inputs'][number]; index: number}> = []
    tx.inputs.forEach((input, index) => {
      const utxo = byOutpoint.get(`${input.txId}:${input.vOut}`)
      if (utxo != null) {
        if (utxo.isLocked) throw new Error(`The registration spends a coin this wallet has locked: ${utxo.address}`)
        if (paths.has(utxo.address) || importedAddresses.has(utxo.address)) {
          sources.push({index, address: utxo.address, amountDuffs: utxo.satoshis})
          return
        }
      }
      unresolved.push({input, index})
    })

    if (importedAddresses.size > 0 && unresolved.length > 0) {
      const resolved = await Promise.all(unresolved.map(async ({input, index}) => {
        try {
          const {transaction} = await coreSDK(network).getTransaction(input.txId)
          const output = Transaction.fromBytes(transaction).outputs[input.vOut]
          if (output == null) return null
          const address = output.getAddress(sdkUtils.networkValueToEnumValue(network)) ?? ''
          return importedAddresses.has(address) ? {index, address, amountDuffs: output.satoshis} : null
        } catch (err) {
          log.warn(`wallet ${walletId}: shared registration funding input ${input.txId}:${input.vOut} not resolved:`, err)
          return null
        }
      }))
      for (const source of resolved) if (source != null) sources.push(source)
    }

    return sources
  }

  private sharedRegistrationPreview(
    {tx, shares, signableShares, network}: Pick<SharedRegistrationBase, 'tx' | 'shares' | 'signableShares' | 'network'>,
  ): SharedRegistrationPreview {
    const payload = tx.extraPayload as ProRegTX
    const earlyPenalty = payload.earlyPenalty ?? 0n
    const collateralScript = Script.sharedCollateral().hex()
    return {
      consentHash: tx.consentHash(),
      type: payload.type === MASTERNODE_TYPE_CODE.Evo ? 'Evo' : 'Regular',
      collateral: {txid: payload.collateralOutpoint.txId, vout: payload.collateralOutpoint.vOut},
      serviceAddress: payload.ipAddress == null ? null : `${payload.ipAddress}:${payload.port}`,
      operatorPublicKey: requireBasicOperatorKey(payload.pubKeyOperator),
      operatorReward: payload.operatorReward,
      votingAddress: payload.getVotingAddress(network),
      payouts: (payload.payouts ?? []).map(payout => ({
        address: payout.getPayoutAddress(network) ?? null,
        reward: payout.reward,
      })),
      platformNodeId: payload.platformNodeID ?? null,
      platformP2PPort: payload.platformP2PPort ?? null,
      platformHttpPort: payload.platformHTTPPort ?? null,
      shares,
      signableShares,
      outputs: tx.outputs.map(output => ({
        address: output.getAddress(sdkUtils.networkValueToEnumValue(network)) ?? null,
        amountDuffs: output.satoshis,
        collateral: output.script.hex() === collateralScript,
      })),
      collateralDuffs: sharedRegistrationCollateralDuffs(tx, shares),
      warning: earlyPenalty === 0n ? SHARED_REGISTRATION_NO_PENALTY_WARNING : null,
    }
  }

  private sharedRegistrationFundingPreview(
    base: SharedRegistrationBase,
    sources: SharedRegistrationFundingInput[],
  ): SharedRegistrationFundingPreview {
    return {
      ...this.sharedRegistrationPreview(base),
      fundingInputs: sources,
      fundingTotalDuffs: sources.reduce((total, source) => total + source.amountDuffs, 0n),
      unresolvedInputs: base.tx.inputs.length - sources.length,
    }
  }

  // The owner chain is public-only in storage, so only the addresses (and thus
  // indexes) are known here; signing derives the private key from the seed. The
  // scan reaches one gap past the deepest index discovery matched, so a share
  // owner key past the first window is found instead of reporting it as absent.
  private ownerIndexes(walletId: string, keys: MasternodeKeys | null, network: Network): Map<string, number> {
    if (keys == null) return new Map()
    const used = (this.listed.get(walletId) ?? []).flatMap(node => [
      ...(node.ownerKeyIndex == null ? [] : [node.ownerKeyIndex]),
      ...(node.shares ?? []).flatMap(share => share.keyIndex == null ? [] : [share.keyIndex]),
    ])
    const deriver = masternodeKeyDeriver(keys, network, 'owner')
    const indexes = new Map<string, number>()
    for (let index = 0; index <= ownerScanLimit(used); index++) indexes.set(deriver.derive(index).address, index)
    return indexes
  }

  private keyFromSecret(role: MasternodeKeyChain, secret: string, network: Network): Pick<ImportedMasternodeKey, 'role' | 'publicKey'> {
    if (!MASTERNODE_KEY_CHAINS.includes(role)) throw new Error(`Unknown masternode key role: ${role}`)
    return {role, publicKey: masternodePublicKey(role, secret, network)}
  }

  private async encryptImportedSecret(walletId: string, privateKey: string, password?: string): Promise<string> {
    if (password == null || password.length === 0) throw new Error('A wallet password is required to save an imported masternode key')
    return withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) =>
      encryptImportedKey(privateKey, seed))
  }

  async removeKey(walletId: string, key: ImportedMasternodeKey): Promise<void> {
    await this.masternodeKeyDAO.removeImportedKey(walletId, key)
    log.info(`wallet ${walletId}: removed a ${key.role} key`)
    await this.rediscover(walletId)
  }

  // Rebuilds the registration from this wallet's own coins and refuses unless it
  // reproduces the submitted bytes, so no output or input can hide behind a signature.
  async signAndBroadcastRegistration(walletId: string, unsignedHex: string, password: string): Promise<MasternodeRegistrationResult> {
    const context = await this.providerTxContext(walletId)
    const plan = await this.registrationTxParams(unsignedHex, context, walletId)
    log.info(`register ${plan.payload.type === MASTERNODE_TYPE_CODE.Evo ? 'Evo' : 'Regular'} on ` +
      `${plan.payload.collateralOutpoint.txId}:${plan.payload.collateralOutpoint.vOut}: broadcasting`)
    const {tx, inputTotal} = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const tx = await this.coreTransactionService.buildSignedProviderTx({
        payload: plan.payload,
        signer: plan.signer,
        inputs: plan.inputs,
        changeAddress: plan.changeAddress,
        inputTotal: plan.inputTotal,
        feeDuffs: plan.feeDuffs,
        seed,
        network: context.network,
      })
      return {tx, inputTotal: plan.inputTotal}
    })
    const {txid, fee, peersAcked} = await this.broadcastProviderTx(tx, inputTotal)
    await this.markPlatformNodeKeyUsed(walletId, plan.payload.platformNodeID ?? null)
      .catch(err => log.warn(`wallet ${walletId}: platform node key not marked used:`, err))
    if (plan.payload.type === MASTERNODE_TYPE_CODE.Evo) {
      const pending = this.pendingIdentities.get(walletId) ?? new Set<string>()
      pending.add(txid)
      this.pendingIdentities.set(walletId, pending)
      await this.masternodeIdentityDAO.save(walletId, masternodeIdentityRows([{
        proTxHash: txid, type: 'Evo', votingAddress: plan.payload.getVotingAddress(context.network),
      }])).catch(err => log.warn(`wallet ${walletId}: node identities not stored:`, err))
    }
    return {proTxHash: txid, fee, peersAcked}
  }

  // The registration the wallet would sign, priced and built but unsigned: its
  // keys are stored xpubs, so no password is asked for.
  async previewRegistration(walletId: string, registration: MasternodeRegistration): Promise<MasternodeRegistrationPreview> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    requireRegistrationFields(registration, wallet.network)
    this.coreTransactionService.classifyAddress(registration.payoutAddress, wallet.network)
    const provided = this.providedKeys(registration, wallet.network)
    const context = await this.providerTxContext(walletId)
    const plan = await this.registrationPlan(registration, provided, context, walletId)
    const selection = this.selectProviderInputs(plan, context)
    // A registration pays change only, so nothing is subtracted before it.
    const {change, feeDuffs} = coreChangeAndFee(selection, 0n)
    return {
      ...this.registrationFromPayload(plan.payload, wallet.network),
      ownerKeyIndex: plan.ownerKeyIndex,
      votingKeyIndex: plan.votingKeyIndex,
      operatorKeyIndex: plan.operatorKeyIndex,
      inputs: coreInputEntries(selection.transferInputs, context.utxos),
      outputs: change,
      feeDuffs,
      unsignedHex: this.coreTransactionService.buildProviderTx({
        payload: plan.payload,
        inputs: selection.transferInputs,
        changeAddress: selection.changeAddress,
        inputTotal: selection.inputTotal,
        feeDuffs: selection.feeDuffs,
      }).hex(),
    }
  }

  private providedKeys(
    registration: MasternodeRegistration,
    network: Network,
  ): Pick<MasternodeRegistration, 'ownerAddress' | 'votingAddress' | 'operatorPublicKey'> {
    const {ownerAddress, votingAddress} = registration
    if (ownerAddress != null) this.coreTransactionService.requireP2pkhAddress(ownerAddress, network, 'owner')
    if (votingAddress != null) this.coreTransactionService.requireP2pkhAddress(votingAddress, network, 'voting')
    return {
      ownerAddress,
      votingAddress,
      operatorPublicKey: registration.operatorPublicKey == null ? null : requireBasicOperatorKey(registration.operatorPublicKey),
    }
  }

  // What the previewed hex must be: a v2 ProRegTx over this wallet's coins whose
  // only output is its change, reproduced byte for byte before it is signed.
  private async registrationTxParams(
    unsignedHex: string,
    {network, grouped, utxos, collaterals, provider}: ProviderTxContext,
    walletId: string,
  ): Promise<{
    payload: ProRegTX
    signer: ProviderTxSigner
    inputs: TransferInput[]
    changeAddress: string
    inputTotal: bigint
    feeDuffs: bigint
  }> {
    const {transaction, payload} = this.requireRegistrationTransaction(unsignedHex)
    const registration = this.registrationFromPayload(payload, network)
    requireRegistrationFields(registration, network)
    this.coreTransactionService.classifyAddress(registration.payoutAddress, network)
    requirePayout(registration.payoutAddress, registration.ownerAddress, registration.votingAddress)

    const coin = requireCollateral(utxos, collaterals, registration)
    // Peers drop a ProRegTx over a mempool collateral without a reason, so the
    // preview may price one, but signing waits for its block.
    if (coin.height === 0) {
      throw new Error('The collateral needs a confirmation first: Core does not accept a mempool output as collateral')
    }
    const paths = addressPaths(grouped)
    const collateralPath = paths.get(coin.address)
    if (collateralPath == null) throw new Error(`No derivation path for address ${coin.address}`)
    await this.requireFreeOperatorKey(registration.operatorPublicKey, provider)
    if (registration.platformNodeId != null) await this.requireFreePlatformNodeId(walletId, registration.platformNodeId, provider, true)

    const {inputs, inputTotal} = this.requireRegistrationInputs(transaction, utxos, coin, collaterals, paths)
    const {changeAddress, changeDuffs} = this.requireRegistrationChange(transaction, paths, network, coin.address)
    const feeDuffs = inputTotal - changeDuffs
    if (feeDuffs <= 0n) throw new Error('The registration pays no fee')

    const rebuilt = this.coreTransactionService.proRegPayload(registration, {
      ownerKeyId: bytesToHex(sdkUtils.addressToPublicKeyHash(registration.ownerAddress)),
      votingKeyId: bytesToHex(sdkUtils.addressToPublicKeyHash(registration.votingAddress)),
      operatorPublicKey: registration.operatorPublicKey,
    }, network)

    // The preview priced exactly this selection; anything above the quote is
    // the dust change it folds into the fee, never a burn the renderer chose.
    const quotedFeeDuffs = coreFeeDuffsFor(
      this.preferences.general.coreFeeMultiplier, inputs.length, 1, false, rebuilt.signedSize())
    if (feeDuffs < quotedFeeDuffs || feeDuffs - quotedFeeDuffs >= DUST_THRESHOLD_DUFFS) {
      throw new Error('The registration fee does not match the quoted network fee')
    }

    const reproduced = this.coreTransactionService.buildProviderTx({payload: rebuilt, inputs, changeAddress, inputTotal, feeDuffs})
    if (reproduced.hex() !== unsignedHex.toLowerCase()) {
      throw new Error('The transaction does not match the registration this wallet would build')
    }
    return {payload: rebuilt, signer: {kind: 'address', derivationPath: collateralPath, address: coin.address}, inputs, changeAddress, inputTotal, feeDuffs}
  }

  // Untrusted hex: the shape is settled before any field is read from it.
  private requireRegistrationTransaction(unsignedHex: string): {transaction: Transaction; payload: ProRegTX} {
    let transaction: Transaction
    try {
      transaction = Transaction.fromHex(unsignedHex)
    } catch {
      throw new Error('Not a transaction')
    }
    const payload = transaction.extraPayload
    if (transaction.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER || !(payload instanceof ProRegTX)) {
      throw new Error('Not a registration transaction')
    }
    if (payload.version !== PROTX_VERSION || payload.mode !== 0 || payload.netInfo != null ||
        payload.payouts != null || payload.shares != null || payload.joinSigs != null) {
      throw new Error('Only a v2 registration without shares is supported')
    }
    if (payload.payloadSig !== '') throw new Error('The registration is already signed')
    if (payload.type !== MASTERNODE_TYPE_CODE.Regular && payload.type !== MASTERNODE_TYPE_CODE.Evo) {
      throw new Error(`Unknown masternode type: ${payload.type}`)
    }
    return {transaction, payload}
  }

  // The payload's own fields, so a preview shows exactly what the hex carries.
  private registrationFromPayload(payload: ProRegTX, network: Network): ParsedMasternodeRegistration {
    const payoutAddress = payload.getPayoutAddress(network)
    if (payoutAddress == null) throw new Error('The registration has no payout address')
    return {
      type: payload.type === MASTERNODE_TYPE_CODE.Evo ? 'Evo' : 'Regular',
      collateral: {txid: payload.collateralOutpoint.txId, vout: payload.collateralOutpoint.vOut},
      serviceAddress: payload.ipAddress == null ? null : `${payload.ipAddress}:${payload.port}`,
      payoutAddress,
      operatorReward: payload.operatorReward,
      ownerAddress: payload.getOwnerAddress(network),
      votingAddress: payload.getVotingAddress(network),
      operatorPublicKey: requireBasicOperatorKey(payload.pubKeyOperator),
      platformNodeId: payload.platformNodeID ?? null,
      platformP2PPort: payload.platformP2PPort ?? null,
      platformHttpPort: payload.platformHTTPPort ?? null,
    }
  }

  private requireRegistrationInputs(
    transaction: Transaction,
    utxos: UTXO[],
    coin: UTXO,
    collaterals: MasternodeCollateral[],
    paths: Map<string, string>,
  ): {inputs: TransferInput[]; inputTotal: bigint} {
    const byOutpoint = new Map(utxos.map(utxo => [`${utxo.txId}:${utxo.vOut}`, utxo]))
    const seen = new Set<string>()
    let inputTotal = 0n
    const inputs: TransferInput[] = transaction.inputs.map(input => {
      const reference = `${input.txId}:${input.vOut}`
      if (seen.has(reference)) throw new Error('The registration spends an input twice')
      seen.add(reference)
      const utxo = byOutpoint.get(reference)
      if (utxo == null) throw new Error(`An input is not an unspent coin of this wallet: ${reference}`)
      if (utxo.height === 0) throw new Error('An input needs a confirmation first')
      if (utxo === coin) throw new Error('The collateral may not pay the registration fee')
      if (collaterals.some(row => row.txid === utxo.txId && row.vout === utxo.vOut)) {
        throw new Error('A masternode collateral may not pay the registration fee')
      }
      const derivationPath = paths.get(utxo.address)
      if (derivationPath == null) throw new Error(`No derivation path for address ${utxo.address}`)
      inputTotal += utxo.satoshis
      return {txId: utxo.txId, vOut: utxo.vOut, script: utxo.script, derivationPath, address: utxo.address}
    })
    if (inputs.length === 0) throw new Error('The registration has no coin to pay its fee')
    return {inputs, inputTotal}
  }

  private requireRegistrationChange(
    transaction: Transaction,
    paths: Map<string, string>,
    network: Network,
    collateralAddress: string,
  ): {changeAddress: string; changeDuffs: bigint} {
    if (transaction.outputs.length > 1) throw new Error('A registration pays its change and nothing else')
    if (transaction.outputs.length === 0) return {changeAddress: collateralAddress, changeDuffs: 0n}

    const [output] = transaction.outputs
    const address = output.script.getAddress(network)
    if (address == null || paths.get(address) == null) {
      throw new Error('The registration pays an address that is not this wallet\'s')
    }
    return {changeAddress: address, changeDuffs: output.satoshis}
  }

  private async registrationPlan(
    registration: MasternodeRegistration,
    provided: Pick<MasternodeRegistration, 'ownerAddress' | 'votingAddress' | 'operatorPublicKey'>,
    {network, keys, owned, provider, grouped, utxos, collaterals}: ProviderTxContext,
    walletId: string,
  ): Promise<MasternodeRegistrationPlan> {
    const coin = requireCollateral(utxos, collaterals, registration)
    const resolved: MasternodeRegistration = {
      ...registration,
      platformNodeId: registration.type === 'Evo'
        ? registration.platformNodeId ?? await this.registrationPlatformNodeId(walletId, registration, provider)
        : null,
    }
    const collateralPath = addressPaths(grouped).get(coin.address)
    if (collateralPath == null) throw new Error(`No derivation path for address ${coin.address}`)

    // One index for all three: a node not confirmed yet lists no owner key, so
    // the owner chain alone would hand out the index that node already took.
    const index = provided.operatorPublicKey == null
      ? await this.freeOperatorKeyIndex(owned, keys, network, provider)
      : unusedKeyIndex(owned, ...MASTERNODE_KEY_CHAINS)
    const derived = (chain: MasternodeKeyChain): string => masternodeKeyDeriver(keys, network, chain).derive(index).address
    const ownerAddress = provided.ownerAddress ?? derived('owner')
    const votingAddress = provided.votingAddress ?? derived('voting')
    const operatorPublicKey = provided.operatorPublicKey ?? derived('operator')
    if (provided.operatorPublicKey != null) await this.requireFreeOperatorKey(operatorPublicKey, provider)
    if (resolved.type === 'Evo' && resolved.platformNodeId == null) {
      throw new Error('An Evo masternode needs its platform node id')
    }
    requirePayout(registration.payoutAddress, ownerAddress, votingAddress)
    return {
      payload: this.coreTransactionService.proRegPayload(resolved, {
        ownerKeyId: bytesToHex(sdkUtils.addressToPublicKeyHash(ownerAddress)),
        votingKeyId: bytesToHex(sdkUtils.addressToPublicKeyHash(votingAddress)),
        operatorPublicKey,
      }, network),
      signer: {kind: 'address', derivationPath: collateralPath, address: coin.address},
      // The sign step refuses an unconfirmed fee coin, so the preview must not pick one.
      spendable: utxos.filter(utxo => utxo !== coin && utxo.height > 0),
      ownerAddress,
      votingAddress,
      operatorPublicKey,
      ownerKeyIndex: provided.ownerAddress == null ? index : null,
      votingKeyIndex: provided.votingAddress == null ? index : null,
      operatorKeyIndex: provided.operatorPublicKey == null ? index : null,
    }
  }

  // The coins a provider transaction adds for its fee, priced against the
  // payload's signed size — the selection register and its preview share.
  private selectProviderInputs(plan: ProviderTxPlan, {grouped, collaterals}: ProviderTxContext): TransferInputSelection {
    const {coreFeeMultiplier} = this.preferences.general
    const feeForInputs = (inputsCount: number): bigint => {
      const fee = coreFeeDuffsFor(coreFeeMultiplier, inputsCount, 1, false, plan.payload.signedSize())
      // A provider payload is small, so its byte-priced fee can fall below what
      // peers relay. Floor it, and let input selection fund the difference.
      return fee < MIN_RELAY_FEE_DUFFS ? MIN_RELAY_FEE_DUFFS : fee
    }
    return selectTransferInputs(
      grouped,
      withoutCollaterals(plan.spendable, collaterals),
      DUST_THRESHOLD_DUFFS,
      feeForInputs,
    )
  }

  async previewKeyRotation(walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate): Promise<MasternodeKeyRotationPreview> {
    requireProTxHash(proTxHash)
    const context = await this.providerTxContext(walletId)
    const {network, keys, owned, utxos, grouped} = context
    if (update.operator.kind === 'external') requireBasicOperatorKey(update.operator.publicKey)
    if (update.voting.kind === 'external') this.coreTransactionService.requireP2pkhAddress(update.voting.address, network, 'voting')
    if (update.payoutAddress != null) this.coreTransactionService.classifyAddress(update.payoutAddress, network)
    const paths = addressPaths(grouped)
    const node = ownerNode(owned, proTxHash, paths)
    const owner = node.ownerKeyIndex != null
      ? masternodeKeyDeriver(keys, network, 'owner').derive(node.ownerKeyIndex)
      : {address: node.ownerAddress!, derivationPath: paths.get(node.ownerAddress!)!}
    const nextVotingAddress = update.voting.kind === 'keep' ? node.votingAddress
      : update.voting.kind === 'wallet' ? masternodeKeyDeriver(keys, network, 'voting').derive(unusedKeyIndex(owned, 'voting')).address
      : update.voting.address
    this.coreTransactionService.requireP2pkhAddress(nextVotingAddress, network, 'voting')
    if (nextVotingAddress === node.collateralAddress) throw new Error('The voting key may not be the collateral address')
    const nextPayoutAddress = requirePayout(update.payoutAddress ?? node.payeeAddress, owner.address, nextVotingAddress)
    const nextOperatorPublicKey = await this.operatorKey(node, update.operator, context)
    const payload = this.coreTransactionService.proUpRegPayload(proTxHash, nextOperatorPublicKey, nextVotingAddress, nextPayoutAddress, network)
    const selection = this.selectProviderInputs({
      payload,
      signer: {kind: 'address', derivationPath: owner.derivationPath, address: owner.address},
      spendable: utxos,
    }, context)
    const diff = computeKeyRotationDiff(node, update, {nextPayoutAddress, nextOperatorPublicKey, nextVotingAddress})
    return {
      proTxHash,
      feeDuffs: selection.feeDuffs,
      ownerAddress: owner.address,
      currentPayoutAddress: node.payeeAddress,
      nextPayoutAddress,
      currentOperatorPublicKey: node.operatorPublicKey,
      nextOperatorPublicKey,
      operatorUsesWalletKey: update.operator.kind === 'wallet',
      currentVotingAddress: node.votingAddress,
      nextVotingAddress,
      votingUsesWalletKey: update.voting.kind === 'wallet',
      ...diff,
    }
  }

  // A ProUpRegTx restates all three fields, so a kept one is the node's current value.
  async updateRegistrar(walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate, password: string): Promise<MasternodeUpdateResult> {
    requireProTxHash(proTxHash)
    const {network: walletNetwork} = await requireWallet(this.walletDAO, walletId)
    if (update.operator.kind === 'external') requireBasicOperatorKey(update.operator.publicKey)
    if (update.voting.kind === 'external') this.coreTransactionService.requireP2pkhAddress(update.voting.address, walletNetwork, 'voting')
    if (update.payoutAddress != null) this.coreTransactionService.classifyAddress(update.payoutAddress, walletNetwork)
    return this.sendProviderTx(walletId, password, async context => {
      const {network, keys, owned, utxos, grouped} = context
      const paths = addressPaths(grouped)
      const node = ownerNode(owned, proTxHash, paths)
      const owner = node.ownerKeyIndex != null
        ? masternodeKeyDeriver(keys, network, 'owner').derive(node.ownerKeyIndex)
        : {address: node.ownerAddress!, derivationPath: paths.get(node.ownerAddress!)!}

      const votingAddress = update.voting.kind === 'keep' ? node.votingAddress
        : update.voting.kind === 'wallet' ? masternodeKeyDeriver(keys, network, 'voting').derive(unusedKeyIndex(owned, 'voting')).address
        : update.voting.address
      this.coreTransactionService.requireP2pkhAddress(votingAddress, network, 'voting')
      if (votingAddress === node.collateralAddress) throw new Error('The voting key may not be the collateral address')

      const payoutAddress = requirePayout(update.payoutAddress ?? node.payeeAddress, owner.address, votingAddress)
      log.info(`update registrar ${proTxHash}: operator ${update.operator.kind}, voting ${update.voting.kind}, ` +
        `payout ${update.payoutAddress == null ? 'kept' : 'set'}`)

      return {
        payload: this.coreTransactionService.proUpRegPayload(proTxHash, await this.operatorKey(node, update.operator, context), votingAddress, payoutAddress, network),
        signer: {kind: 'address', derivationPath: owner.derivationPath, address: owner.address},
        spendable: utxos,
      }
    }, proTxHash)
  }

  // The operator signs. The key may be derived by this wallet or imported, so a
// shared node's service update works from the operator's own key. A node run by
// a hosting provider is updated by that provider.
  async updateService(walletId: string, proTxHash: string, update: MasternodeServiceUpdate, password: string): Promise<MasternodeUpdateResult> {
    requireProTxHash(proTxHash)
    const {network: walletNetwork} = await requireWallet(this.walletDAO, walletId)
    serviceAddressParts(update.serviceAddress, walletNetwork)
    if (update.operatorPayoutAddress != null) this.coreTransactionService.classifyAddress(update.operatorPayoutAddress, walletNetwork)
    return this.sendProviderTx(walletId, password, async ({network, owned, utxos, imported}, seed) => {
      const node = operatedNode(owned, proTxHash)
      const type = node.type === 'Evo' ? 'Evo' : 'Regular'
      requireServiceUpdate(type, update, network)
      const v24Active = this.walletSyncService.getListedMasternodes(network)?.v24Active ?? false
      const signer = await this.operatorSigner(walletId, node, imported, seed)
      log.info(`update service ${proTxHash}: ${type}, service ${update.serviceAddress}, operator ${signer.kind}`)
      return {
        payload: this.coreTransactionService.proUpServPayload(type, proTxHash, update, v24Active, network),
        signer,
        spendable: utxos,
      }
    }, proTxHash)
  }

  // Revoking resets the node's service and PoSe-bans it; only the owner's
  // ProUpRegTx with a new operator key brings it back.
  async revoke(walletId: string, proTxHash: string, reason: RevocationReason, password: string): Promise<MasternodeUpdateResult> {
    requireProTxHash(proTxHash)
    if (!(reason in REVOCATION_REASON_CODE)) throw new Error(`Unknown revocation reason: ${reason}`)
    return this.sendProviderTx(walletId, password, async ({owned, utxos, imported}, seed) => {
      const node = revocableNode(owned, proTxHash)
      const signer = await this.operatorSigner(walletId, node, imported, seed)
      log.info(`revoke ${proTxHash}: ${reason}, operator ${signer.kind}`)
      return {
        payload: this.coreTransactionService.proUpRevPayload(proTxHash, reason),
        signer,
        spendable: utxos,
      }
    }, proTxHash)
  }

  async dissolveSharedMasternode(walletId: string, proTxHash: string, password: string): Promise<MasternodeUpdateResult> {
    requireProTxHash(proTxHash)
    const hash = proTxHash.toLowerCase()
    const context = await this.providerTxContext(walletId)
    if (!context.owned.some(entry => entry.proTxHash.toLowerCase() === hash)) {
      throw new Error('Not a masternode of this wallet')
    }
    if (!this.walletSyncService.getListedMasternodes(context.network)?.proTxHashes.has(hash)) {
      this.walletSyncService.refreshListedMasternodes()
      throw new Error("The network's masternode list does not carry this node: its collateral was spent, or the list is still arriving")
    }
    const dapi = coreSDK(context.network)
    const [dapiTx, best] = await Promise.all([
      dapi.getTransaction(hash),
      dapi.getBestBlockHeight(),
    ])
    if (dapiTx.height == null || dapiTx.height <= 0) {
      throw new Error('The shared masternode registration is not confirmed yet')
    }
    const registrationTx = Transaction.fromBytes(dapiTx.transaction)
    if (registrationTx.hash().toLowerCase() !== hash) throw new Error('The registration transaction does not match the masternode')
    const base = await this.sharedRegistrationBase(walletId, registrationTx.hex())
    const payload = registrationTx.extraPayload as ProRegTX
    const actorIndex = base.signableShares[0]
    if (actorIndex == null) throw new Error('This wallet does not hold the share owner key for this share')

    const proDis = new ProDisTx(PRO_DIS_TX_VERSION, hash, actorIndex, [EMPTY_COMPACT_SIGNATURE_HEX])

    const quotedFee = coreFeeDuffsFor(this.preferences.general.coreFeeMultiplier, 1, base.shares.length, false, proDis.bytes().byteLength)
    const feeDuffs = quotedFee < MIN_RELAY_FEE_DUFFS ? MIN_RELAY_FEE_DUFFS : quotedFee
    const outputs = unilateralDissolveOutputs(
      base.shares,
      actorIndex,
      payload.earlyPeriodBlocks ?? 0,
      payload.earlyPenalty ?? 0n,
      dapiTx.height,
      best.height,
      feeDuffs,
    )
    const transaction = this.coreTransactionService.buildDissolveTx({
      proTxHash: hash,
      collateralVout: payload.collateralOutpoint.vOut,
      actorIndex,
      sigs: [EMPTY_COMPACT_SIGNATURE_HEX],
      outputs,
      network: base.network,
    })
    const signed = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const root = HDKey.fromMasterSeed(seed, HD_VERSIONS[base.network])
      const share = base.shares[actorIndex]
      let key: PrivateKey
      if (base.importedOwners.has(share.ownerAddress)) {
        const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, 'owner', share.ownerAddress)
        if (secret == null) throw new Error('This wallet does not hold the share owner key for this share')
        key = PrivateKey.fromWIF(decryptImportedKey(secret, seed))
      } else {
        const ownerAccount = base.keys == null ? null : root.derive(masternodeAccountPath(base.network, 'owner'))
        const index = base.ownerIndexes.get(share.ownerAddress)
        const path = base.ownedPaths.get(share.ownerAddress)
        const proposal = index != null && ownerAccount != null
          ? ownerAccount.deriveChild(index).privateKey
          : path == null ? null : derivePath256(root, path).privateKey
        if (proposal == null) throw new Error('This wallet does not hold the share owner key for this share')
        key = PrivateKey.fromBytes(proposal, base.network, true)
      }
      const signature = signSharedDissolve(transaction, key)
      if (sharedDissolveSigner(transaction, signature, base.network) !== share.ownerAddress) {
        throw new Error("The share owner key does not match the registration's share owner")
      }
      ;(transaction.extraPayload as ProDisTx).sigs = [signature]
      return transaction
    })
    const collateralDuffs = base.shares.reduce((sum, share) => sum + share.amountDuffs, 0n)
    log.info(`dissolve shared masternode ${hash}: share ${actorIndex + 1}, fee ${feeDuffs}`)
    return this.broadcastProviderTx(signed, collateralDuffs)
  }

  private async signDissolveForShare(
    walletId: string,
    base: SharedRegistrationBase,
    actorIndex: number,
    transaction: Transaction,
    password: string,
  ): Promise<Transaction> {
    return withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const root = HDKey.fromMasterSeed(seed, HD_VERSIONS[base.network])
      const share = base.shares[actorIndex]
      let key: PrivateKey
      if (base.importedOwners.has(share.ownerAddress)) {
        const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, 'owner', share.ownerAddress)
        if (secret == null) throw new Error('This wallet does not hold the share owner key for this share')
        key = PrivateKey.fromWIF(decryptImportedKey(secret, seed))
      } else {
        const ownerAccount = base.keys == null ? null : root.derive(masternodeAccountPath(base.network, 'owner'))
        const index = base.ownerIndexes.get(share.ownerAddress)
        const path = base.ownedPaths.get(share.ownerAddress)
        const proposal = index != null && ownerAccount != null
          ? ownerAccount.deriveChild(index).privateKey
          : path == null ? null : derivePath256(root, path).privateKey
        if (proposal == null) throw new Error('This wallet does not hold the share owner key for this share')
        key = PrivateKey.fromBytes(proposal, base.network, true)
      }
      const signature = signSharedDissolve(transaction, key)
      if (sharedDissolveSigner(transaction, signature, base.network) !== share.ownerAddress) {
        throw new Error("The share owner key does not match the registration's share owner")
      }
      ;(transaction.extraPayload as ProDisTx).sigs = [signature]
      return transaction
    })
  }

  async createSharedStandbyDissolve(walletId: string, proTxHash: string, password: string): Promise<SharedStandbyCreateResult> {
    requireProTxHash(proTxHash)
    const hash = proTxHash.toLowerCase()
    const context = await this.providerTxContext(walletId)
    if (!context.owned.some(entry => entry.proTxHash.toLowerCase() === hash)) {
      throw new Error('Not a masternode of this wallet')
    }
    const dapi = coreSDK(context.network)
    const [dapiTx, best] = await Promise.all([
      dapi.getTransaction(hash),
      dapi.getBestBlockHeight(),
    ])
    if (dapiTx.height == null || dapiTx.height <= 0) {
      throw new Error('The shared masternode registration is not confirmed yet')
    }
    const registrationTx = Transaction.fromBytes(dapiTx.transaction)
    if (registrationTx.hash().toLowerCase() !== hash) throw new Error('The registration transaction does not match the masternode')
    const base = await this.sharedRegistrationBase(walletId, registrationTx.hex())
    const payload = registrationTx.extraPayload as ProRegTX
    const actorIndex = base.signableShares[0]
    if (actorIndex == null) throw new Error('This wallet does not hold the share owner key for this share')

    const earlyPeriodBlocks = payload.earlyPeriodBlocks ?? 0
    const earlyPenaltyDuffs = payload.earlyPenalty ?? 0n
    const fullValidFrom = dapiTx.height + earlyPeriodBlocks
    const proDis = new ProDisTx(PRO_DIS_TX_VERSION, hash, actorIndex, [EMPTY_COMPACT_SIGNATURE_HEX])
    const quotedFee = coreFeeDuffsFor(this.preferences.general.coreFeeMultiplier, 1, base.shares.length, false, proDis.bytes().byteLength)
    const feeDuffs = quotedFee < MIN_RELAY_FEE_DUFFS ? MIN_RELAY_FEE_DUFFS : quotedFee

    const fullOutputs = unilateralDissolveOutputs(
      base.shares, actorIndex, earlyPeriodBlocks, 0n, dapiTx.height, fullValidFrom, feeDuffs,
    )
    const fullTx = this.coreTransactionService.buildDissolveTx({
      proTxHash: hash,
      collateralVout: payload.collateralOutpoint.vOut,
      actorIndex,
      sigs: [EMPTY_COMPACT_SIGNATURE_HEX],
      outputs: fullOutputs,
      network: base.network,
    })
    const signedFull = await this.signDissolveForShare(walletId, base, actorIndex, fullTx, password)

    let signedImmediateHex: string | null = null
    if (earlyPenaltyDuffs > 0n && best.height + 1 < fullValidFrom) {
      const immediateOutputs = unilateralDissolveOutputs(
        base.shares, actorIndex, earlyPeriodBlocks, earlyPenaltyDuffs, dapiTx.height, best.height, feeDuffs,
      )
      const immediateTx = this.coreTransactionService.buildDissolveTx({
        proTxHash: hash,
        collateralVout: payload.collateralOutpoint.vOut,
        actorIndex,
        sigs: [EMPTY_COMPACT_SIGNATURE_HEX],
        outputs: immediateOutputs,
        network: base.network,
      })
      const signedImmediate = await this.signDissolveForShare(walletId, base, actorIndex, immediateTx, password)
      signedImmediateHex = signedImmediate.hex()
    }

    const bundle: SharedStandbyBundle = {
      kind: STANDBY_BUNDLE_KIND,
      version: STANDBY_BUNDLE_VERSION,
      network: base.network,
      proTxHash: hash,
      shareIndex: actorIndex,
      shareCount: base.shares.length,
      earlyPeriodBlocks,
      earlyPenaltyDuffs,
      feeDuffs,
      fullValidFrom,
      createdAt: Math.floor(Date.now() / 1000),
      fullTxHex: signedFull.hex(),
      immediateTxHex: signedImmediateHex,
    }
    return {
      bundle,
      json: serializeStandbyBundle(bundle),
      fileName: standbyBundleFileName(hash, actorIndex),
    }
  }

  async inspectSharedStandbyFile(walletId: string, json: string): Promise<SharedStandbyFileInspection> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    let bundle: SharedStandbyBundle
    try {
      bundle = parseStandbyBundle(json, wallet.network)
    } catch (err) {
      return {
        valid: false,
        network: null,
        proTxHash: null,
        shareIndex: null,
        shareCount: null,
        earlyPenaltyDuffs: null,
        feeDuffs: null,
        fullValidFrom: null,
        createdAt: null,
        hasFull: false,
        hasImmediate: false,
        fullTxid: null,
        immediateTxid: null,
        recommendedVariant: null,
        fullValidNow: false,
        currentHeight: null,
        error: err instanceof Error ? err.message : String(err),
      }
    }

    try {
      const fullTx = Transaction.fromHex(bundle.fullTxHex)
      if (fullTx.type !== TransactionType.TRANSACTION_PROVIDER_DISSOLVE) {
        throw new Error('Full standby transaction is not a ProDisTx dissolve transaction')
      }
      const immediateTx = bundle.immediateTxHex != null ? Transaction.fromHex(bundle.immediateTxHex) : null
      if (immediateTx != null && immediateTx.type !== TransactionType.TRANSACTION_PROVIDER_DISSOLVE) {
        throw new Error('Immediate standby transaction is not a ProDisTx dissolve transaction')
      }
      const statusHeight = this.walletSyncService.getStatus().tipHeight
      const currentHeight = statusHeight > 0 ? statusHeight : null
      const fullValidNow = currentHeight != null && currentHeight + 1 >= bundle.fullValidFrom
      return {
        valid: true,
        network: bundle.network,
        proTxHash: bundle.proTxHash,
        shareIndex: bundle.shareIndex,
        shareCount: bundle.shareCount,
        earlyPenaltyDuffs: bundle.earlyPenaltyDuffs,
        feeDuffs: bundle.feeDuffs,
        fullValidFrom: bundle.fullValidFrom,
        createdAt: bundle.createdAt,
        hasFull: true,
        hasImmediate: immediateTx != null,
        fullTxid: fullTx.hash(),
        immediateTxid: immediateTx?.hash() ?? null,
        recommendedVariant: chooseStandbyVariant(bundle, currentHeight),
        fullValidNow,
        currentHeight,
        error: null,
      }
    } catch (err) {
      return {
        valid: false,
        network: bundle.network,
        proTxHash: bundle.proTxHash,
        shareIndex: bundle.shareIndex,
        shareCount: bundle.shareCount,
        earlyPenaltyDuffs: bundle.earlyPenaltyDuffs,
        feeDuffs: bundle.feeDuffs,
        fullValidFrom: bundle.fullValidFrom,
        createdAt: bundle.createdAt,
        hasFull: false,
        hasImmediate: false,
        fullTxid: null,
        immediateTxid: null,
        recommendedVariant: null,
        fullValidNow: false,
        currentHeight: null,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }

  async broadcastSharedStandbyDissolve(
    walletId: string,
    json: string,
    variant?: StandbyDissolveVariant,
  ): Promise<SharedStandbyBroadcastResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const bundle = parseStandbyBundle(json, wallet.network)
    const statusHeight = this.walletSyncService.getStatus().tipHeight
    const currentHeight = statusHeight > 0 ? statusHeight : null
    const chosen = chooseStandbyVariant(bundle, currentHeight, variant)
    const txHex = chosen === 'immediate' && bundle.immediateTxHex != null ? bundle.immediateTxHex : bundle.fullTxHex
    const tx = Transaction.fromHex(txHex)
    if (tx.type !== TransactionType.TRANSACTION_PROVIDER_DISSOLVE) {
      throw new Error('Standby bundle does not contain a valid ProDisTx dissolve transaction')
    }
    const broadcast = await this.walletSyncService.broadcastTransaction(tx.hex())
    log.info(`broadcast shared standby dissolve ${bundle.proTxHash} (${chosen}): ${broadcast.txid}`)
    return {
      proTxHash: bundle.proTxHash,
      variant: chosen,
      txid: broadcast.txid,
      fee: bundle.feeDuffs,
      peersAcked: broadcast.peersDelivered.length,
    }
  }

  private async operatorSigner(walletId: string, node: Masternode, imported: ImportedMasternodeKey[], seed: Uint8Array): Promise<ProviderTxSigner> {
    if (node.operatorKeyIndex != null) return {kind: 'operator', index: node.operatorKeyIndex}
    const key = imported.find(entry => entry.role === 'operator' && entry.hasPrivateKey && carriesKey(node, entry))
    if (key == null) throw new Error("This wallet does not hold the masternode's operator key")
    const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, 'operator', key.publicKey)
    if (secret == null) throw new Error("This wallet does not hold the masternode's operator key")
    return {kind: 'operatorSecret', secretKey: hexToBytes(decryptImportedKey(secret, seed))}
  }

  // Operator keys are unique across the list, so an external one is checked
  // against it; a wallet one is unused by construction.
  private async operatorKey(node: Masternode, choice: OperatorKeyChoice, {network, keys, owned, imported, provider}: ProviderTxContext): Promise<string> {
    const deriver = masternodeKeyDeriver(keys, network, 'operator')
    if (choice.kind === 'wallet') return deriver.derive(await this.freeOperatorKeyIndex(owned, keys, network, provider, ['operator'])).address
    if (choice.kind === 'keep') {
      if (node.operatorKeyIndex != null) return deriver.derive(node.operatorKeyIndex).address
      return imported.find(key => key.role === 'operator' && carriesKey(node, key))?.publicKey
        ?? bytesToHex(bls.toBasicPublicKey(hexToBytes(node.operatorPublicKey)))
    }
    const publicKey = requireBasicOperatorKey(choice.publicKey)
    await this.requireFreeOperatorKey(publicKey, provider, node.proTxHash)
    return publicKey
  }

  // A registration takes one index across owner, voting and operator, so it must
  // be free on every chain. Operator keys are unique network-wide, and the list
  // can carry one the local discovery did not claim; the network decides.
  private async freeOperatorKeyIndex(
    owned: Masternode[],
    keys: MasternodeKeys,
    network: Network,
    provider: WalletProvider,
    chains: MasternodeKeyChain[] = MASTERNODE_KEY_CHAINS,
  ): Promise<number> {
    const used = new Set(owned.flatMap(node => chains.map(chain => node[`${chain}KeyIndex` as const])))
    const deriver = masternodeKeyDeriver(keys, network, 'operator')
    const candidates: Array<{index: number; values: string[]}> = []
    for (let index = 0; index <= MASTERNODE_KEY_MAX_INDEX && candidates.length < MASTERNODE_KEY_WINDOW.gapLimit; index++) {
      if (used.has(index)) continue
      candidates.push({index, values: masternodeFilterValues('operator', deriver.derive(index).address)})
    }
    if (candidates.length === 0) throw new Error('No unused operator key in this wallet')

    const listed = await provider.getMasternodes('operator', candidates.flatMap(({values}) => values))
    if (listed == null) throw new Error('The masternode list has not arrived yet')
    const taken = new Set(listed.flatMap(node => nodeKeyValues('operator', node)))
    const free = candidates.find(({values}) => values.every(value => !taken.has(value)))
    if (free == null) throw new Error('No unused operator key in this wallet')
    return free.index
  }

  // Core refuses a second node on one operator key. `except` is the node being
  // updated, which already carries it.
  private async requireFreeOperatorKey(publicKey: string, provider: WalletProvider, except?: string): Promise<void> {
    const listed = await provider.getMasternodes('operator', masternodeFilterValues('operator', publicKey))
    if (listed == null) throw new Error('The masternode list has not arrived yet')
    if (listed.some(entry => entry.proTxHash !== except)) throw new Error('Another masternode already uses this operator key')
  }

  // An Evo's platform node id may be left to the wallet. The network's current
  // list and the wallet's own registration history decide which derived key is
  // free; the local `used` flag only stops this wallet from issuing one twice.
  private async registrationPlatformNodeId(
    walletId: string,
    registration: MasternodeRegistration,
    provider: WalletProvider,
  ): Promise<string | null> {
    if (registration.type !== 'Evo') return null
    if (registration.platformNodeId != null) {
      await this.requireFreePlatformNodeId(walletId, registration.platformNodeId, provider)
      return registration.platformNodeId
    }

    const candidates = (await this.masternodeKeyDAO.getPlatformNodeKeys(walletId)).filter(({used}) => !used)
    if (candidates.length === 0) {
      throw new Error('No unused platform node key in this wallet: re-enter the wallet password to derive more')
    }

    const used = await this.usedPlatformNodeIds(walletId, provider)
    if (used == null) throw new Error('The masternode list has not arrived yet')
    const taken = candidates.filter(({publicKey}) => used.has(bytesToHex(platformNodeId(publicKey))))
    await this.masternodeKeyDAO.markPlatformNodeKeysUsed(walletId, taken.map(({keyIndex}) => keyIndex))
    const free = candidates.find(({publicKey}) => !used.has(bytesToHex(platformNodeId(publicKey))))
    if (free == null) {
      throw new Error('No unused platform node key in this wallet: re-enter the wallet password to derive more')
    }
    return bytesToHex(platformNodeId(free.publicKey))
  }

  private async requireFreePlatformNodeId(
    walletId: string,
    nodeId: string,
    provider: WalletProvider,
    fresh = false,
  ): Promise<void> {
    const normalized = nodeId.toLowerCase()
    const keys = await this.masternodeKeyDAO.getPlatformNodeKeys(walletId)
    if (keys.some(({used, publicKey}) => used && bytesToHex(platformNodeId(publicKey)) === normalized)) {
      throw new Error('Another masternode already uses this platform node id')
    }
    const used = await this.usedPlatformNodeIds(walletId, provider, fresh)
    if (used == null) throw new Error('The masternode list has not arrived yet')
    if (used.has(normalized)) {
      throw new Error('Another masternode already uses this platform node id')
    }
  }

  // Dashscan walks the whole wallet history for this answer, and a preview is
  // often requested several times in a row. The sign step asks for a fresh one.
  private async usedPlatformNodeIds(
    walletId: string,
    provider: WalletProvider,
    fresh = false,
  ): Promise<Set<string> | null> {
    const cached = this.platformNodeIdsCache.get(walletId)
    if (!fresh && cached != null && Date.now() - cached.at < PLATFORM_NODE_HISTORY_TTL_MS) return cached.ids
    const ids = await provider.getRegisteredPlatformNodeIds()
    if (ids == null) return null
    this.platformNodeIdsCache.set(walletId, {ids, at: Date.now()})
    return ids
  }

  private async markPlatformNodeKeyUsed(walletId: string, nodeId: string | null): Promise<void> {
    if (nodeId == null) return
    const normalized = nodeId.toLowerCase()
    const keys = await this.masternodeKeyDAO.getPlatformNodeKeys(walletId)
    const key = keys.find(({publicKey}) => bytesToHex(platformNodeId(publicKey)) === normalized)
    if (key != null) await this.masternodeKeyDAO.markPlatformNodeKeysUsed(walletId, [key.keyIndex])
    this.platformNodeIdsCache.get(walletId)?.ids.add(normalized)
  }

  // Everything a provider transaction is planned from. No seed: the provider keys
  // are the stored xpubs, so a preview resolves them too.
  private async providerTxContext(walletId: string): Promise<ProviderTxContext> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (!this.listed.has(walletId)) await this.discover(walletId)
    const listed = this.listed.get(walletId)
    if (listed == null) throw new Error('The masternode list has not arrived yet')
    const owned = listed.filter(node => node.isWatchOnly !== true)
    const keys = await this.walletDAO.getMasternodeKeys(walletId)
    if (keys == null) throw new Error('Masternode keys are derived at the next password check')

    const provider = this.providers.forWallet(walletId, wallet.network)
    await provider.ensureReady()
    const [grouped, utxos, imported, collaterals] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(walletId),
      provider.getWalletUtxos(),
      this.masternodeKeyDAO.getImportedKeys(walletId),
      this.masternodeDAO.getCollaterals(walletId),
    ])
    return {network: wallet.network, keys, owned, imported, provider, grouped, utxos, collaterals}
  }

  // The change is the only output, so it is what has to clear dust. `target` is
  // the node an update names: one no longer listed is dropped by every peer silently.
  private async sendProviderTx(
    walletId: string,
    password: string,
    plan: (context: ProviderTxContext, seed: Uint8Array) => Promise<ProviderTxPlan>,
    target?: string,
  ): Promise<MasternodeUpdateResult> {
    const context = await this.providerTxContext(walletId)
    const {network} = context
    const {tx, inputTotal} = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      if (target != null && !this.walletSyncService.getListedMasternodes(network)?.proTxHashes.has(target)) {
        this.walletSyncService.refreshListedMasternodes()
        throw new Error("The network's masternode list does not carry this node: its collateral was spent, or the list is still arriving")
      }
      const providerPlan = await plan(context, seed)
      const selection = this.selectProviderInputs(providerPlan, context)
      const tx = await this.coreTransactionService.buildSignedProviderTx({
        payload: providerPlan.payload,
        signer: providerPlan.signer,
        inputs: selection.transferInputs,
        changeAddress: selection.changeAddress,
        inputTotal: selection.inputTotal,
        feeDuffs: selection.feeDuffs,
        seed,
        network,
      })
      return {tx, inputTotal: selection.inputTotal}
    })

    return this.broadcastProviderTx(tx, inputTotal)
  }

  private async broadcastProviderTx(tx: Transaction, inputTotal: bigint): Promise<MasternodeUpdateResult> {
    const fee = inputTotal - tx.outputs.reduce((sum, output) => sum + output.satoshis, 0n)
    log.info(`provider tx ${tx.hash()} (type ${tx.type}, ${tx.inputs.length} input(s), fee ${fee} duffs): broadcasting`)
    // Peers drop an invalid tx without a reason, so the bytes are the only trace.
    const broadcast = await this.walletSyncService.broadcastTransaction(tx.hex()).catch(error => {
      log.error(`provider tx broadcast failed, rawtx: ${tx.hex()}`)
      throw error
    })
    log.info(`provider tx ${broadcast.txid} delivered to ${broadcast.peersDelivered.length} peer(s)`)
    return {
      txid: broadcast.txid,
      fee,
      peersAcked: broadcast.peersDelivered.length,
    }
  }

  // A run in flight already answers this ask, so a second one would only repeat
  // its requests.
  discover(walletId: string): Promise<void> {
    const existing = this.discoveryInflight.get(walletId)
    if (existing != null) return existing
    const run = this.runDiscovery(walletId).finally(() => this.discoveryInflight.delete(walletId))
    this.discoveryInflight.set(walletId, run)
    return run
  }

  // After a key change or a newly arrived list, the run in flight may have read
  // the state from before it: queue a fresh pass behind it instead of joining it.
  rediscover(walletId: string): Promise<void> {
    const existing = this.discoveryInflight.get(walletId)
    if (existing == null) return this.discover(walletId)
    return existing.catch(() => {}).then(() => this.discover(walletId))
  }

  forgetWallet(walletId: string): void {
    this.deletedWallets.add(walletId)
    this.listed.delete(walletId)
    this.pendingIdentities.delete(walletId)
    this.platformNodeIdsCache.delete(walletId)
    this.discoveryInflight.delete(walletId)
  }

  // Leaves the stored collaterals as they are when the source has no masternode
  // list or a request fails, so a known collateral is never forgotten by an outage.
  private async runDiscovery(walletId: string): Promise<void> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const [keys, imported, paths] = await Promise.all([
      this.walletDAO.getMasternodeKeys(walletId),
      this.masternodeKeyDAO.getImportedKeys(walletId),
      this.getOwnedAddressPaths(walletId),
    ])

    const provider = this.providers.forWallet(walletId, wallet.network)
    const collateral = collateralUtxos(await provider.getWalletUtxos())
    const [found, walks, rawSpecialTxs] = await Promise.all([
      provider.getMasternodes('collateral', [...new Set(collateral.map(({address}) => address))]),
      Promise.all(MASTERNODE_WALKED_CHAINS.map(chain => this.walkKeyChain(provider, wallet.network, keys, imported, chain, paths))),
      this.transactionDAO.getRawSpecialTransactions(walletId),
    ])
    if (found == null) return
    const local = localSharedRegistrations(rawSpecialTxs, wallet.network)

    const matches = {} as Record<MasternodeKeyFilter, Map<string, number>>
    const ownerIndexes = new Map<string, number>()
    for (const {chain, matches: chainMatches, ownerIndexes: chainOwners} of walks) {
      matches[chain] = chainMatches
      chainOwners.forEach((index, address) => ownerIndexes.set(address, index))
    }
    const localByHash = new Map(local.map(node => [node.proTxHash, node]))
    for (const node of local) {
      const index = node.shares?.map(share => ownerIndexes.get(share.ownerAddress)).find(value => value != null)
      if (index != null) matches.owner.set(node.proTxHash, index)
    }
    const nodes = new Map<string, NetworkMasternode>()
    for (const node of [...found, ...walks.flatMap(({nodes: chainNodes}) => chainNodes)]) {
      const localNode = localByHash.get(node.proTxHash)
      const hasAmounts = node.shares?.some(share => share.amountDuffs > 0n) ?? false
      nodes.set(node.proTxHash, localNode != null && !hasAmounts && (node.isShared == null || node.isShared)
        ? {...node, isShared: true, shares: localNode.shares}
        : node)
    }
    for (const node of local) if (!nodes.has(node.proTxHash)) nodes.set(node.proTxHash, node)

    const candidates = ownedMasternodes([...nodes.values()], matches, imported, collateral, ownerIndexes, paths)
    const now = Date.now()
    for (const {proTxHash} of candidates) if (!this.firstSeen.has(proTxHash)) this.firstSeen.set(proTxHash, now)
    const {existing, unsettled} = existingMasternodes(candidates, this.walletSyncService.getListedMasternodes(wallet.network), this.firstSeen)
    if (unsettled) this.walletSyncService.refreshListedMasternodes()
    if (this.deletedWallets.has(walletId)) return
    const owned = await Promise.all(existing.map(node => this.withEvonodeStatus(node, wallet.network)))
    const watched = this.watchedMasternodeDAO ? await this.watchedMasternodeDAO.listByWallet(walletId) : []
    const watchedByHash = new Map(watched.map(row => [row.proTxHash.toLowerCase(), row]))
    const ownedHashes = new Set(owned.map(node => node.proTxHash.toLowerCase()))
    const missingWatchHashes = watched
      .map(row => row.proTxHash.toLowerCase())
      .filter(hash => !ownedHashes.has(hash))
    const resolvedWatched = missingWatchHashes.length > 0 && provider.getMasternodesByProTxHashes != null
      ? (await provider.getMasternodesByProTxHashes(missingWatchHashes)) ?? []
      : []
    const resolvedWatchedByHash = new Map(resolvedWatched.map(node => [node.proTxHash.toLowerCase(), node]))
    const watchedEntries: Masternode[] = []
    for (const row of watched) {
      const key = row.proTxHash.toLowerCase()
      if (ownedHashes.has(key)) continue
      const match = resolvedWatchedByHash.get(key)
      if (match != null) {
        const enriched = await this.withEvonodeStatus({
          ...match,
          ownerKeyIndex: null,
          votingKeyIndex: null,
          operatorKeyIndex: null,
          importedRoles: [],
          importedSigningRoles: [],
          shares: match.shares?.map(share => ({...share, keyIndex: null, imported: false, canSign: false})) ?? null,
          isWatchOnly: true,
          watchLabel: row.label,
        }, wallet.network)
        watchedEntries.push(enriched)
      } else {
        watchedEntries.push(this.placeholderWatchedMasternode(row))
      }
    }
    const mergedForDisplay: Masternode[] = [
      ...owned.map(node => {
        const watch = watchedByHash.get(node.proTxHash.toLowerCase())
        return watch == null ? node : {...node, watchLabel: watch.label}
      }),
      ...watchedEntries,
    ]
    const stored = await this.masternodeDAO.getCollaterals(walletId)
    const followed = new Set(stored.filter(row => row.followed).map(({proTxHash}) => proTxHash))
    const followedNow = await provider.watchMasternodes(owned, owned.filter(({proTxHash}) => !followed.has(proTxHash)))
    await this.masternodeDAO.replaceCollaterals(walletId, collateralsToStore(owned, stored, followedNow))
    this.listed.set(walletId, mergedForDisplay)
    const pending = this.pendingIdentities.get(walletId)
    try {
      const keep = [...owned.map(({proTxHash}) => proTxHash), ...(pending ?? [])]
      await this.masternodeIdentityDAO.replace(walletId, masternodeIdentityRows(owned), keep)
    } catch (err) {
      log.warn(`wallet ${walletId}: node identities not stored:`, err)
    }
    for (const {proTxHash} of owned) pending?.delete(proTxHash)
    if (pending?.size === 0) this.pendingIdentities.delete(walletId)
    log.debug(`wallet ${walletId}: ${owned.length} masternode(s)`)
  }

  private async walkKeyChain(
    provider: WalletProvider,
    network: Network,
    keys: MasternodeKeys | null,
    imported: ImportedMasternodeKey[],
    chain: MasternodeKeyFilter,
    paths: ReadonlyMap<string, string>,
  ): Promise<{chain: MasternodeKeyFilter; nodes: NetworkMasternode[]; matches: Map<string, number>; ownerIndexes: Map<string, number>}> {
    const nodes: NetworkMasternode[] = []
    const matches = new Map<string, number>()
    const ownerIndexes = new Map<string, number>()
    const values = imported.filter(({role}) => role === chain)
      .flatMap(({publicKey}) => masternodeFilterValues(chain, publicKey))
    if (chain === 'owner' || chain === 'voting') {
      for (const address of paths.keys()) values.push(address)
    }
    nodes.push(...await provider.getMasternodes(chain, values) ?? [])
    // A wallet created before the key tables gets its keys at the next password check.
    if (keys != null) {
      await runAddressWindow(masternodeKeyDeriver(keys, network, chain), {
        scan: async () => null,
        probe: async derived => {
          if (chain === 'owner') for (const {index, address} of derived) ownerIndexes.set(address, index)
          const listed = await provider.getMasternodes(chain, derived.flatMap(({address}) => masternodeFilterValues(chain, address))) ?? []
          nodes.push(...listed)
          const probeMatches = matchMasternodeKeys(chain, derived, listed)
          probeMatches.forEach((index, proTxHash) => matches.set(proTxHash, index))
          const used = new Set(probeMatches.values())
          return derived.map(({index}) => ({index, isUsed: used.has(index)}))
        },
      }, memoryWindowStore(), MASTERNODE_KEY_WINDOW)
    }
    return {chain, nodes, matches, ownerIndexes}
  }

  // A list without PoSe scores (p2p) leaves an evonode to report its own over
  // DAPI. Unverifiable, which is acceptable for a node the wallet holds a key of.
  private async withEvonodeStatus(node: Masternode, network: Network): Promise<Masternode> {
    if (node.type !== 'Evo' || node.posePenaltyScore != null || node.serviceAddress == null || node.platformHttpPort == null) return node
    const key = `${node.proTxHash}:${node.serviceAddress}:${node.platformHttpPort}`
    const cached = this.evonodeScores.get(key)
    const withScore = (score: number | null): Masternode =>
      score == null ? node : {...node, posePenaltyScore: score}
    if (cached != null && Date.now() - cached.checkedAt < EVONODE_STATUS_REFRESH_MS) return withScore(cached.score)
    const host = node.serviceAddress.slice(0, node.serviceAddress.lastIndexOf(':'))
    try {
      const {response} = await createCoreClient(`https://${host}:${node.platformHttpPort}`)
        .getMasternodeStatus({}, {timeout: EVONODE_STATUS_TIMEOUT_MS})
      const score = bytesToHex(response.proTxHash) === node.proTxHash ? response.posePenalty : null
      this.evonodeScores.set(key, {checkedAt: Date.now(), score})
      return withScore(score)
    } catch (err) {
      log.debug(`${network} evonode ${node.proTxHash} did not report its status:`, err)
      this.evonodeScores.set(key, {checkedAt: Date.now(), score: cached?.score ?? null})
      return withScore(cached?.score ?? null)
    }
  }
}
