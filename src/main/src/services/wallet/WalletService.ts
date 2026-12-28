import {randomBytes} from 'crypto'
import {PrivateKey, Transaction as SDKTransaction} from 'dash-core-sdk'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {WalletDAO} from '../../database/WalletDAO'
import {AddressDAO} from '../../database/AddressDAO'
import {TransactionDAO} from '../../database/TransactionDAO'
import {PaymentRequestDAO} from '../../database/PaymentRequestDAO'
import {IdentityDAO} from '../../database/IdentityDAO'
import {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {MasternodeDAO} from '../../database/MasternodeDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {Network} from '../../types/Network'
import {Address} from '../../types/Address'
import {GroupedAddresses} from '../../types/GroupedAddresses'
import {Wallet} from '../../types/Wallet'
import {Transaction} from "../../types/Transaction";
import {PreparedTransfer} from "../../types/SendResult";
import {coreTransactions} from '../../protocol/core/transactions'
import {classifyAddress} from '../../utils/coreAddress'
import {encryptMnemonic} from "../../utils";
import {platformAccountXpub} from '../../utils/platformAddress'
import {withUnlockedWallet as runWithUnlockedWallet} from "../../utils/walletSeed";
import type {UnlockedWallet} from "../../types/UnlockedWallet";
import {requireSelectedWallet, requireWallet} from '../../utils/requireWallet'
import {dashPayAccountPath} from '../../utils/dashPayKeys'
import {masternodeKeyDeriver, masternodeKeys} from '../../utils/masternodeKeys'
import {platformNodeKeyRows} from '../../utils/platformNodeKeys'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {
  COIN_TYPE,
  CORE_ADDRESS_WINDOW,
  MASTERNODE_KEY_MAX_INDEX,
  MASTERNODE_KEY_WINDOW,
  MASTERNODE_PLATFORM_KEY_BATCH,
  PLATFORM_ACCOUNT,
} from '../../constants/addresses'
import {coreFeeDuffsFor} from '../../utils/coreFeeRate'
import {identityPath} from '../../utils/identityKeys'
import {coreAccountPath, coreAddressDeriver} from "../../utils/addressDiscovery";
import {CoreSpendSource, ListedUtxo} from '../../types/CoinSelection'
import {withCollateralFlag} from '../../utils/masternodes'
import {CoreRecipient} from '../../types/CoreTransaction'
import {SigningKey, SignTransactionInput} from '../../types/SigningKey'
import {selectableTransferUtxos, selectTransferInputs} from '../../utils/transferInputs'
import {Preferences} from '../../preferences'
import {ConnectionStatus} from '../../types/ConnectionStatus'
import {Logger} from '../../utils/logger'

const log = new Logger('wallet')

export class WalletService {
  private walletDAO: WalletDAO
  private addressDAO: AddressDAO
  private transactionDAO: TransactionDAO
  private paymentRequestDAO: PaymentRequestDAO
  private identityDAO: IdentityDAO
  private masternodeKeyDAO: MasternodeKeyDAO
  private masternodeDAO: MasternodeDAO
  private providers: WalletProviderFactory
  private preferences: Preferences
  private pbkdf2Iterations: number
  // Derivation only — a DashPlatformSDK would build a gRPC pool and fetch the
  // evonode list to do local maths.
  private keyPair = new KeyPairController()

  constructor(
    walletDAO: WalletDAO,
    addressDAO: AddressDAO,
    transactionDAO: TransactionDAO,
    paymentRequestDAO: PaymentRequestDAO,
    identityDAO: IdentityDAO,
    masternodeKeyDAO: MasternodeKeyDAO,
    masternodeDAO: MasternodeDAO,
    providers: WalletProviderFactory,
    preferences: Preferences,
    pbkdf2Iterations: number,
  ) {
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.transactionDAO = transactionDAO
    this.paymentRequestDAO = paymentRequestDAO
    this.identityDAO = identityDAO
    this.masternodeKeyDAO = masternodeKeyDAO
    this.masternodeDAO = masternodeDAO
    this.providers = providers
    this.preferences = preferences
    this.pbkdf2Iterations = pbkdf2Iterations
  }

  async createWallet(seedphrase: string, network: Network, password: string): Promise<string> {
    const walletId = randomBytes(4).toString('hex')
    const encryptedMnemonic = encryptMnemonic(seedphrase, password, this.pbkdf2Iterations)

    const seed = this.keyPair.mnemonicToSeed(seedphrase)
    try {
      const providerKeys = masternodeKeys(seed, network)

      await this.walletDAO.saveWallet(encryptedMnemonic, walletId, network, null)

      const hdKey = this.keyPair.seedToHdKey(seed, network)
      const coinType = COIN_TYPE[network]
      const accountId = 0

      const platformXpub = await this.keyPair.derivePlatformAccountXpub(seed, network, PLATFORM_ACCOUNT)
      await this.walletDAO.setPlatformXpub(walletId, platformXpub)

      const coreAccountNode = await this.keyPair.derivePath(hdKey, coreAccountPath(coinType, accountId))
      await this.walletDAO.setCoreXpub(walletId, coreAccountNode.publicExtendedKey)
      await this.walletDAO.setDashPayXpub(walletId, (await this.keyPair.derivePath(hdKey, dashPayAccountPath(network))).publicExtendedKey)
      await this.walletDAO.saveMasternodeKeys(walletId, providerKeys)
      await this.masternodeKeyDAO.savePlatformNodeKeys(walletId, platformNodeKeyRows(seed, network, 0, MASTERNODE_PLATFORM_KEY_BATCH))

      const coreXpub = coreAccountNode.publicExtendedKey
      const addresses: Address[] = []

      for (const isChange of [false, true]) {
        const deriver = coreAddressDeriver(coreXpub, network, isChange)
        for (let index = 0; index < CORE_ADDRESS_WINDOW.gapLimit; index++) {
          const {address, derivationPath} = deriver.derive(index)
          addresses.push({walletId, accountId, address, derivationPath, index, isChange, isUsed: false, label: null})
        }
      }

      await this.addressDAO.insertAddresses(addresses)
    } finally {
      seed.fill(0)
    }

    return walletId
  }

  async recordIdentities(walletId: string, network: Network, identities: Array<{index: number; identifier: string}>): Promise<void> {
    if (identities.length === 0) return
    await this.identityDAO.insertIdentities(identities.map(entry => ({
      walletId,
      identityIndex: entry.index,
      derivationPath: identityPath(network, entry.index),
      identifier: entry.identifier,
    })))
  }

  async deleteWallet(walletId: string): Promise<void> {
    await this.walletDAO.deleteWallet(walletId)
  }

  async getAllWallets(): Promise<Wallet[]> {
    return this.walletDAO.getAllWallets()
  }

  async getWalletById(walletId: string): Promise<Wallet | null> {
    return this.walletDAO.getWalletById(walletId)
  }

  async getSelectedWallet(): Promise<Wallet | null> {
    return this.walletDAO.getSelectedWallet()
  }

  async getConnectionStatus(wallet: Wallet): Promise<ConnectionStatus> {
    try {
      return await this.providers
        .forWallet(wallet.walletId, wallet.network)
        .getConnectionStatus()
    } catch (err) {
      // Neither provider's implementation throws, so anything landing here is
      // the provider itself failing to build — not an offline indexer.
      log.warn(`${wallet.walletId}: connection status unavailable:`, err)
      return 'unavailable'
    }
  }

  async setSelectedWallet(walletId: string): Promise<void> {
    await this.walletDAO.setSelectedWallet(walletId)
  }

  async setAddressLabel(walletId: string, address: string, label: string): Promise<void> {
    return this.addressDAO.setAddressLabel(walletId, address, label)
  }

  // The retroactive half of a payment request's lockIncoming flag: every coin
  // already sitting on the address is locked. The provider is the UTXO source
  // in both connection modes; the local transaction store is not.
  lockAddressUtxos = async (walletId: string, address: string): Promise<void> => {
    const wallet = await requireWallet(this.walletDAO, walletId)
    try {
      const utxos = await this.providers.forWallet(walletId, wallet.network).getWalletUtxos()
      for (const utxo of utxos) {
        if (utxo.address !== address) continue
        await this.transactionDAO.setUtxoLocked(walletId, utxo.txId, utxo.vOut, true)
      }
    } catch (err) {
      // The request is local; a UTXO source outage must not block it. New coins
      // still lock when the lock listener sees them.
      log.warn(`${walletId}: could not lock coins already on ${address}:`, err)
    }
  }

  async setWalletLabel(walletId: string, label: string | null): Promise<void> {
    return this.walletDAO.updateLabel(walletId, label)
  }

  async setUtxoLocked(walletId: string, txid: string, vout: number, locked: boolean): Promise<void> {
    return this.transactionDAO.setUtxoLocked(walletId, txid, vout, locked)
  }

  // No password: the account xpub is persisted, and a receive address is public
  // derivation off it. Only signing needs the seed.
  async addAddress(walletId: string, isChange: boolean): Promise<Address> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (wallet.coreXpub == null) {
      throw new Error('Wallet addresses are not derived yet')
    }

    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const chain = isChange ? grouped.change : grouped.receiving
    const index = chain.reduce((max, a) => Math.max(max, a.index), -1) + 1
    const {address, derivationPath} = coreAddressDeriver(wallet.coreXpub, wallet.network, isChange).derive(index)

    const row: Address = {
      walletId,
      accountId: 0,
      address,
      derivationPath,
      index,
      isChange,
      isUsed: false,
      label: null
    }
    await this.addressDAO.insertAddresses([row])

    return row
  }

  async getReceiveAddress(walletId: string): Promise<string> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const reserved = new Set((await this.paymentRequestDAO.getRequests(walletId)).map(request => request.address))
    const provider = this.providers.forWallet(wallet.walletId, wallet.network)
    return provider.nextUnusedAddress(reserved)
  }

  async getAddressesByWalletId(walletId: string): Promise<GroupedAddresses> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const addresses = await this.addressDAO.getAddressesByWalletId(walletId)

    const provider = this.providers.forWallet(wallet.walletId, wallet.network)

    const all = [...addresses.receiving, ...addresses.change]
    const infos = await provider.getAddressInfos(all.map(a => a.address))
    const byAddress = new Map(infos.map(info => [info.address, info]))

    // TODO: add real usd balance
    const withBalance = (address: Address): Address => ({
      ...address,
      balance: byAddress.get(address.address)?.balance ?? 0n,
      txCount: byAddress.get(address.address)?.txCount ?? 0,
      usdBalance: '0.0'
    })

    return {
      receiving: addresses.receiving.map(withBalance),
      change: addresses.change.map(withBalance)
    }
  }

  async getCoreTransactions(walletId: string): Promise<Transaction[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    return this.providers.forWallet(wallet.walletId, wallet.network).getWalletTransactions()
  }

  // Mid-scan the set grows under the picker, so listing refuses; a paused store
  // is a stable snapshot. Sends keep the stricter ensureReady gate.
  async getUtxos(walletId: string): Promise<ListedUtxo[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const provider = this.providers.forWallet(wallet.walletId, wallet.network)
    await provider.ensureReadyToList()
    const [grouped, utxos, collaterals] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(walletId),
      provider.getWalletUtxos(),
      this.masternodeDAO.getCollaterals(walletId),
    ])

    return withCollateralFlag(selectableTransferUtxos(grouped, utxos), collaterals)
  }

  async getTransactionByHash(hash: string, network: Network): Promise<Transaction> {
    const wallet = await requireSelectedWallet(this.walletDAO)

    const provider = this.providers.forWallet(wallet.walletId, network)

    return provider.getTransactionByHash(hash)
  }

  async getCoreBalance(walletId: string): Promise<bigint> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    return this.providers.forWallet(wallet.walletId, wallet.network).getWalletBalance()
  }

  async getBalance(address: string | string[], network: Network): Promise<bigint> {
    const wallet = await requireSelectedWallet(this.walletDAO)
    const provider = this.providers.forWallet(wallet.walletId, network)

    return await provider.getBalance(address)
  }

  withUnlockedWallet<T>(
    walletId: string,
    password: string,
    work: (unlocked: UnlockedWallet) => Promise<T>,
    requirePlatformXpub = true,
  ): Promise<T> {
    return runWithUnlockedWallet(this.walletDAO, walletId, password, async unlocked => {
      if (!requirePlatformXpub) return work(unlocked)
      const platformXpub = await platformAccountXpub(this.walletDAO, unlocked.wallet, unlocked.seed)
      return work({wallet: {...unlocked.wallet, platformXpub}, seed: unlocked.seed})
    })
  }

  // One transaction pays many addresses: each recipient is another output, which
  // costs another slice of the per-byte fee rather than another transaction.
  async prepareTransfer(
    walletId: string,
    recipients: CoreRecipient[],
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<PreparedTransfer> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const network = wallet.network
    const amountDuffs = recipients.reduce((sum, recipient) => sum + recipient.amountDuffs, 0n)
    const outputs = recipients.map(recipient => ({
      ...recipient,
      recipientType: classifyAddress(recipient.address, network),
    }))
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const provider = this.providers.forWallet(walletId, network)
    await provider.ensureReady()
    const {coreFeeMultiplier} = this.preferences.general
    const {transferInputs, inputTotal, changeAddress, feeDuffs} = selectTransferInputs(
      grouped,
      await this.providers.spendableUtxos(walletId, network, source),
      amountDuffs,
      inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, outputs.length, true),
      source,
      changeTo,
    )
    const tx = coreTransactions.buildTransfer({
      inputs: transferInputs,
      outputs,
      changeAddress,
      inputTotal,
      feeDuffs,
    })
    const outputTotal = tx.outputs.reduce((sum, output) => sum + output.satoshis, 0n)
    return {
      unsignedHex: tx.hex(),
      inputs: transferInputs.map((input, index) => ({inputIndex: index, address: input.address})),
      amount: amountDuffs,
      fee: inputTotal - outputTotal,
      changeAddress: tx.outputs.length > recipients.length ? changeAddress : null,
    }
  }

  private async signingKeys(wallet: Wallet): Promise<Map<string, SigningKey>> {
    const [grouped, keys, imported] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(wallet.walletId),
      this.walletDAO.getMasternodeKeys(wallet.walletId),
      this.masternodeKeyDAO.getImportedKeys(wallet.walletId),
    ])
    const byAddress = new Map<string, SigningKey>()
    for (const address of [...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])]) {
      byAddress.set(address.address, {kind: 'derived', address: address.address, path: address.derivationPath, role: 'wallet'})
    }
    if (keys != null) {
      for (const role of ['owner', 'voting', 'collateral'] as const) {
        const deriver = masternodeKeyDeriver(keys, wallet.network, role)
        for (let index = 0; index < MASTERNODE_KEY_WINDOW.gapLimit; index++) {
          const {address, derivationPath} = deriver.derive(index)
          byAddress.set(address, {kind: 'derived', address, path: derivationPath, role})
        }
      }
    }
    for (const key of imported) {
      if (!key.hasPrivateKey || (key.role !== 'owner' && key.role !== 'voting')) continue
      if (!byAddress.has(key.publicKey)) {
        byAddress.set(key.publicKey, {kind: 'imported', address: key.publicKey, path: null, role: key.role})
      }
    }
    return byAddress
  }

  // Signs only the listed inputs of an already-built transaction. The address
  // is read from the spent output when omitted; a given one must match it.
  async signTransaction(wallet: Wallet, txHex: string, inputs: SignTransactionInput[], seed: Uint8Array): Promise<string> {
    const walletId = wallet.walletId
    const transaction = SDKTransaction.fromHex(txHex)
    const signers = await this.signingKeys(wallet)

    for (const {inputIndex, address} of inputs) {
      const input = transaction.inputs[inputIndex]
      const spentAddress = await this.transactionDAO.getOutputAddress(walletId, input.txId, input.vOut)
      if (address != null && spentAddress != null && address !== spentAddress) {
        throw new Error(`Input ${inputIndex} spends ${spentAddress}, not ${address}`)
      }
      const signAddress = address ?? spentAddress
      if (signAddress == null) {
        throw new Error(`Input ${inputIndex} has no address to sign with; pass one explicitly`)
      }

      // Only a stored output can name a provider key deeper than the window
      // signingKeys walks; a caller's unknown address is refused as is.
      const key = signers.get(signAddress)
        ?? (spentAddress == null ? null : await this.signingKeyForAddress(walletId, wallet, signAddress, signers))
      if (key == null) throw new Error(`Address ${signAddress} is not a signing key of this wallet`)
      if (key.kind === 'imported') {
        const privateKey = await this.importedPrivateKey(walletId, key, seed)
        coreTransactions.signTransactionWithKey(transaction, inputIndex, privateKey, wallet.network)
      } else {
        coreTransactions.signTransaction(transaction, inputIndex, key.path, seed, wallet.network)
      }
    }
    return transaction.hex()
  }

  // signingKeys walks only the first masternode window; a deeper provider
  // key still signs, so the rest of the chain is searched before refusing.
  private async signingKeyForAddress(
    walletId: string,
    wallet: Wallet,
    address: string,
    signers: Map<string, SigningKey>,
  ): Promise<SigningKey> {
    const keys = await this.walletDAO.getMasternodeKeys(walletId)
    if (keys != null) {
      for (const role of ['owner', 'voting', 'collateral'] as const) {
        const deriver = masternodeKeyDeriver(keys, wallet.network, role)
        for (let index = MASTERNODE_KEY_WINDOW.gapLimit; index <= MASTERNODE_KEY_MAX_INDEX; index++) {
          const {address: candidate, derivationPath} = deriver.derive(index)
          if (candidate !== address) continue
          const key: SigningKey = {kind: 'derived', address, path: derivationPath, role}
          signers.set(address, key)
          return key
        }
      }
    }
    throw new Error(`Address ${address} is not a signing key of this wallet`)
  }

  private async importedPrivateKey(walletId: string, key: Extract<SigningKey, {kind: 'imported'}>, seed: Uint8Array): Promise<PrivateKey> {
    const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, key.role, key.address)
    if (secret == null) throw new Error(`No stored private key for ${key.address}`)
    return PrivateKey.fromWIF(decryptImportedKey(secret, seed))
  }

}
