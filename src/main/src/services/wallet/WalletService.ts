import {randomBytes} from 'crypto'
import {PrivateKey, Transaction as SDKTransaction} from 'dash-core-sdk'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {PlatformWorkerService} from '../platform/PlatformWorkerService'
import {WalletDAO} from '../../database/WalletDAO'
import {AddressDAO} from '../../database/AddressDAO'
import {TransactionDAO} from '../../database/TransactionDAO'
import {PaymentRequestDAO} from '../../database/PaymentRequestDAO'
import {IdentityDAO} from '../../database/IdentityDAO'
import {PlatformTransactionDAO} from '../../database/PlatformTransactionDAO'
import {ShieldedAddressDAO} from '../../database/ShieldedAddressDAO'
import {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {MasternodeDAO} from '../../database/MasternodeDAO'
import {MasternodeWithdrawalDAO} from '../../database/MasternodeWithdrawalDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {WalletProvider} from '../../providers/WalletProvider'
import {Network} from '../../types/Network'
import {Address} from '../../types/Address'
import {GroupedAddresses} from '../../types/GroupedAddresses'
import {Wallet} from '../../types/Wallet'
import {WalletBalance} from "../../types/WalletBalance";
import {Transaction} from "../../types/Transaction";
import {WalletHistory} from "../../types/WalletHistory";
import {SendResult} from "../../types/SendResult";
import {IdentityService} from '../platform/IdentityService'
import {PlatformHistoryService} from '../platform/PlatformHistoryService'
import {PlatformTransferService} from '../platform/PlatformTransferService'
import {FeeService} from './FeeService'
import {MasternodeService} from '../core/MasternodeService'
import {CoreTransactionService} from '../core/CoreTransactionService'
import {CoreDiscoveryService} from '../core/CoreDiscoveryService'
import {WalletSyncService} from '../core/WalletSyncService'
import {encryptMnemonic} from "../../utils";
import {withUnlockedWallet} from "../../utils/walletSeed";
import {requireSelectedWallet, requireWallet} from '../../utils/requireWallet'
import {mergePlatformTransactions} from '../../utils/platformExplorerTransactions'
import {shieldedTransactionAmount} from '../../utils/shieldedTransactionAmount'
import {dashPayAccountPath} from '../../utils/dashPayKeys'
import {masternodeKeyDeriver, masternodeKeys} from '../../utils/masternodeKeys'
import {platformNodeKeyRows} from '../../utils/platformNodeKeys'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {dashPayPayments} from '../../utils/dashPayContacts'
import {DashPayDirection, DashPayPayment} from '../../types/DashPay'
import {
  COIN_TYPE,
  CORE_ADDRESS_WINDOW,
  DASHPAY_START_ATTEMPTS,
  DASHPAY_START_RETRY_MS,
  IDENTITY_LOOKAHEAD,
  IDENTITY_SCAN_LIMIT,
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
import {requireCoreRecipients, selectableTransferUtxos, selectTransferInputs} from '../../utils/transferInputs'
import {Preferences} from '../../preferences'
import {
  WITHDRAW_ALL_DEFAULT_CONCURRENCY,
} from '../../constants/masternodeEnhancements'
import {
  MasternodeRewardsSummary,
  MasternodeWithdrawal,
  WithdrawAllDestination,
  WithdrawAllItemRequest,
  WithdrawAllItemResult,
  WithdrawAllResult,
} from '../../types/MasternodeEnhancements'
import {
  buildMasternodeRewardsSummary,
  resolveWithdrawalDestination,
  runWithConcurrency,
  summarizeWithdrawAllResults,
} from '../../utils/masternodeWithdrawAll'
import {ConnectionStatus} from '../../types/ConnectionStatus'
import {Logger} from '../../utils/logger'

const log = new Logger('wallet')
const locks = new Logger('locks')

export class WalletService {
  private walletDAO: WalletDAO
  private addressDAO: AddressDAO
  private transactionDAO: TransactionDAO
  private paymentRequestDAO: PaymentRequestDAO
  private identityDAO: IdentityDAO
  private platformTransactionDAO: PlatformTransactionDAO
  private shieldedAddressDAO: ShieldedAddressDAO
  private masternodeKeyDAO: MasternodeKeyDAO
  private masternodeDAO: MasternodeDAO
  private masternodeWithdrawalDAO?: MasternodeWithdrawalDAO
  private masternodeService?: MasternodeService
  private platformTransferService?: PlatformTransferService
  private feeService?: FeeService
  private identities: IdentityService
  private platformHistory: PlatformHistoryService
  private walletSyncService: WalletSyncService
  private platform: PlatformWorkerService
  private providers: WalletProviderFactory
  private discovery: CoreDiscoveryService
  private coreTransactionService: CoreTransactionService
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
    platformTransactionDAO: PlatformTransactionDAO,
    shieldedAddressDAO: ShieldedAddressDAO,
    masternodeKeyDAO: MasternodeKeyDAO,
    masternodeDAO: MasternodeDAO,
    identities: IdentityService,
    platformHistory: PlatformHistoryService,
    walletSyncService: WalletSyncService,
    platform: PlatformWorkerService,
    providers: WalletProviderFactory,
    discovery: CoreDiscoveryService,
    coreTransactionService: CoreTransactionService,
    preferences: Preferences,
    pbkdf2Iterations: number,
  ) {
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.transactionDAO = transactionDAO
    this.paymentRequestDAO = paymentRequestDAO
    this.identityDAO = identityDAO
    this.platformTransactionDAO = platformTransactionDAO
    this.shieldedAddressDAO = shieldedAddressDAO
    this.masternodeKeyDAO = masternodeKeyDAO
    this.masternodeDAO = masternodeDAO
    this.identities = identities
    this.platformHistory = platformHistory
    this.walletSyncService = walletSyncService
    this.platform = platform
    this.providers = providers
    this.discovery = discovery
    this.coreTransactionService = coreTransactionService
    this.preferences = preferences
    this.pbkdf2Iterations = pbkdf2Iterations
  }

  setMasternodeRewardsDeps(
    masternodeService: MasternodeService,
    masternodeWithdrawalDAO: MasternodeWithdrawalDAO,
    platformTransferService: PlatformTransferService,
    feeService: FeeService,
  ): void {
    this.masternodeService = masternodeService
    this.masternodeWithdrawalDAO = masternodeWithdrawalDAO
    this.platformTransferService = platformTransferService
    this.feeService = feeService
  }

  async getMasternodeRewardsSummary(walletId: string): Promise<MasternodeRewardsSummary> {
    await requireWallet(this.walletDAO, walletId)
    if (!this.masternodeService) throw new Error('Masternode service is not initialized')
    const [nodes, identities] = await Promise.all([
      this.masternodeService.getMasternodesForDisplay(walletId),
      this.identities.getMasternodeIdentities(walletId),
    ])
    let feeCredits: bigint | null = null
    if (this.feeService) {
      const sample = identities.find(entry => entry.role === 'owner')
      const sampleNode = (nodes ?? []).find(node => node.type === 'Evo' && node.payeeAddress != null)
      if (sample != null && sampleNode?.payeeAddress != null) {
        const quote = await this.feeService.estimateFee(walletId, 'identityWithdrawal', {
          amountCredits: sample.balance.amount,
          recipient: sampleNode.payeeAddress,
          identityId: sample.identifier,
        }).catch(() => null)
        feeCredits = quote?.feeCredits ?? null
      }
    }
    return buildMasternodeRewardsSummary(nodes ?? [], identities, feeCredits)
  }

  async getMasternodeWithdrawals(walletId: string, proTxHash?: string | null): Promise<MasternodeWithdrawal[]> {
    await requireWallet(this.walletDAO, walletId)
    if (!this.masternodeWithdrawalDAO) return []
    return this.masternodeWithdrawalDAO.listByWallet(walletId, proTxHash)
  }

  async withdrawAllMasternodeRewards(
    walletId: string,
    items: WithdrawAllItemRequest[],
    destination: WithdrawAllDestination,
    password: string,
  ): Promise<WithdrawAllResult> {
    await requireWallet(this.walletDAO, walletId)
    if (!this.platformTransferService || !this.masternodeWithdrawalDAO) {
      throw new Error('Masternode withdrawal service is not initialized')
    }
    const transferService = this.platformTransferService
    const withdrawalDAO = this.masternodeWithdrawalDAO
    const results = await runWithConcurrency(items, WITHDRAW_ALL_DEFAULT_CONCURRENCY, async (item): Promise<WithdrawAllItemResult> => {
      if (item.amountCredits <= 0n) {
        return {
          proTxHash: item.proTxHash,
          identityId: item.identityId,
          status: 'skipped',
          amountCredits: 0n,
          destinationAddress: item.payoutAddress ?? '',
          transitionHash: null,
          error: 'Amount must be greater than zero',
          withdrawalId: null,
        }
      }
      let targetAddress: string
      try {
        targetAddress = resolveWithdrawalDestination(item, destination)
      } catch (err) {
        return {
          proTxHash: item.proTxHash,
          identityId: item.identityId,
          status: 'skipped',
          amountCredits: item.amountCredits,
          destinationAddress: '',
          transitionHash: null,
          error: err instanceof Error ? err.message : String(err),
          withdrawalId: null,
        }
      }

      const now = Math.floor(Date.now() / 1000)
      const withdrawalId = randomBytes(16).toString('hex')
      await withdrawalDAO.insert({
        walletId,
        id: withdrawalId,
        proTxHash: item.proTxHash.toLowerCase(),
        identityId: item.identityId,
        amountCredits: item.amountCredits,
        destinationAddress: targetAddress,
        status: 'pending',
        transitionHash: null,
        error: null,
        createdAt: now,
        updatedAt: now,
      })

      try {
        const res = await transferService.withdrawIdentityToCore(
          walletId,
          item.identityId,
          targetAddress,
          item.amountCredits,
          password,
        )
        await withdrawalDAO.updateStatus(walletId, withdrawalId, {
          status: 'sent',
          transitionHash: res.stHash,
          error: null,
        })
        return {
          proTxHash: item.proTxHash,
          identityId: item.identityId,
          status: 'sent',
          amountCredits: item.amountCredits,
          destinationAddress: targetAddress,
          transitionHash: res.stHash,
          error: null,
          withdrawalId,
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        await withdrawalDAO.updateStatus(walletId, withdrawalId, {
          status: 'failed',
          error: message,
        })
        return {
          proTxHash: item.proTxHash,
          identityId: item.identityId,
          status: 'failed',
          amountCredits: item.amountCredits,
          destinationAddress: targetAddress,
          transitionHash: null,
          error: message,
          withdrawalId,
        }
      }
    })
    return summarizeWithdrawAllResults(results)
  }

  async createWallet(
    seedphrase: string,
    network: Network,
    password: string,
    options?: { walletId?: string; label?: string | null },
  ): Promise<string> {
    const wordCount = seedphrase.trim().split(/\s+/).length
    if (![12, 15, 18, 21, 24].includes(wordCount)) {
      throw new Error('Seedphrase must be 12, 15, 18, 21, or 24 words')
    }

    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }

    const walletId = options?.walletId ?? randomBytes(4).toString('hex')
    const encryptedMnemonic = encryptMnemonic(seedphrase, password, this.pbkdf2Iterations)

    const seed = this.keyPair.mnemonicToSeed(seedphrase)
    const providerKeys = masternodeKeys(seed, network)

    await this.walletDAO.saveWallet(encryptedMnemonic, walletId, network, options?.label ?? null)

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

    try {
      await this.discovery.discoverCoreAddresses(walletId)
    } catch (e) {
      log.error('core address discovery after wallet creation failed:', e)
    }

    // The scan waits on the masternode list the lock pool fetches, which a first
    // launch only starts here.
    await this.walletSyncService.startLockListen(network, walletId)
      .catch(err => locks.error('failed to start lock listener:', err))

    // The wallet and addresses are already persisted, so a scan that cannot
    // reach the worker must not abandon them — a retry would create a second
    // wallet for the same seed.
    try {
      const {identities} = await this.platform.request('identityScan', network, {
        seed,
        startIndex: 0,
        gapLimit: IDENTITY_LOOKAHEAD,
        scanLimit: IDENTITY_SCAN_LIMIT,
      })

      if (identities.length > 0) {
        await this.identityDAO.insertIdentities(identities.map(entry => ({
          walletId,
          identityIndex: entry.index,
          derivationPath: identityPath(network, entry.index),
          identifier: entry.identifier,
        })))
      }
    } catch (e) {
      log.error('identity discovery after wallet creation failed:', e)
    }

    return walletId
  }

  async deleteWallet(walletId: string): Promise<void> {
    await this.walletSyncService.forgetWallet(walletId)
    await this.walletDAO.deleteWallet(walletId)

    // The DAO may have selected a survivor, and nothing else re-listens for it.
    const selected = await this.walletDAO.getSelectedWallet()
    if (selected != null) {
      await this.walletSyncService.startLockListen(selected.network, selected.walletId)
        .catch(err => locks.error('failed to start lock listener:', err))
    }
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

    const wallet = await this.walletDAO.getWalletById(walletId)
    if (wallet != null) {
      await this.walletSyncService.startLockListen(wallet.network, walletId)
        .catch(err => locks.error('failed to start lock listener:', err))
    }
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
  async addAddress(walletId: string, isChange: boolean): Promise<string> {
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

    await this.walletSyncService.addWatchAddresses(walletId, [row], {forwardOnly: true})

    return address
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

  private async coreReadProvider(wallet: Wallet): Promise<WalletProvider> {
    while (true) {
      const connectionType = this.preferences.general.connectionType
      if (connectionType === 'rpc') await this.discovery.ensureXpubAddressWindow(wallet.walletId)
      if (connectionType === this.preferences.general.connectionType) {
        return this.providers.forWallet(wallet.walletId, wallet.network)
      }
    }
  }

  // Both chains of one wallet, alongside getWalletBalance. Only L1 reaches the
  // network; the platform rows are a store something else keeps current.
  async getTransactions(walletId: string): Promise<WalletHistory> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const provider = await this.coreReadProvider(wallet)

    const [core, platform, shielded] = await Promise.all([
      provider.getWalletTransactions(),
      this.platformTransactionDAO.getTransactions(walletId),
      this.shieldedAddressDAO.getAddresses(walletId),
    ])
    const shieldedAddresses = new Set(shielded.map(row => row.address))
    // Change is derived without a diversifier: the shielded address at index 0.
    const changeAddress = shielded.find(row => row.index === 0)?.address ?? null

    return {
      core,
      // Stored one row per source, so the wallet's own net is the fold of them.
      platform: mergePlatformTransactions(platform)
        .map(transaction => shieldedTransactionAmount(transaction, shieldedAddresses, changeAddress)),
      platformFailed: this.platformHistory.lastRefreshFailed(walletId),
    }
  }

  // Pays a DashPay contact on the next address of the key they sent us; the
  // address never leaves the backend.
  async sendDashPayPayment(walletId: string, identifier: string, contactId: string, amountDuffs: bigint, password: string): Promise<SendResult> {
    const result = await this.send(walletId, password, async (wallet, seed) => {
      const xpub = await this.identities.dashPayContactXpub(walletId, wallet.network, seed, identifier, contactId)
      return [{address: await this.discovery.nextDashPayPayAddress(wallet, identifier, contactId, xpub), amountDuffs}]
    })
    log.info(`dashpay payment ${identifier} -> ${contactId}: ${amountDuffs} duffs in ${result.txid}`)
    return result
  }

  // Both halves of a DashPay refresh: names and contact requests on L2, then
  // the address chains those requests hand out on L1.
  async refreshDashPay(walletId: string): Promise<void> {
    await this.identities.refreshDashPay(walletId)
    await this.discovery.rediscoverCoreAddresses(walletId)
  }

  // New contact requests, then every address chain they hand out. Without a
  // network the chains wait for the next poll.
  async fetchContactRequestsAndDiscover(walletId: string, attempts = 1): Promise<void> {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.identities.refreshDashPayRequests(walletId)
        break
      } catch (err) {
        log.warn(`${walletId}: contact requests not fetched, attempt ${attempt} of ${attempts}:`, err)
        if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, DASHPAY_START_RETRY_MS))
      }
    }

    await this.discovery.discoverCoreAddresses(walletId)
  }

  // Our DashPay chains enter the watch set before the scan reads a block: added
  // later, they would miss what it passed without them.
  async startWalletSync(walletId: string): Promise<void> {
    await this.fetchContactRequestsAndDiscover(walletId, DASHPAY_START_ATTEMPTS)
    await this.walletSyncService.startSync(walletId)
  }

  // Payments between one of our identities and a contact, from our L1 history.
  // Payments we sent show once the contact's key is decrypted in this process.
  async getDashPayPayments(walletId: string, identifier: string, contactId: string): Promise<DashPayPayment[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const core = await this.coreReadProvider(wallet).then(provider => provider.getWalletTransactions())

    const addresses = (direction: DashPayDirection): Set<string> => new Set(this.discovery.dashPayChain(walletId, identifier, contactId, direction).map(({address}) => address))
    return dashPayPayments(core, addresses('receiving'), addresses('external'))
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
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }

    const wallet = await requireSelectedWallet(this.walletDAO)

    const provider = this.providers.forWallet(wallet.walletId, network)

    return provider.getTransactionByHash(hash)
  }

  async getWalletBalance(walletId: string): Promise<WalletBalance> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const provider = await this.coreReadProvider(wallet)

    const addressesBalance = await provider.getWalletBalance()
    const identitiesBalance = await this.identities.totalCredits(walletId, wallet.network)

    return {
      dash: {
        amount: addressesBalance,
        usdAmount: '0.0'
      },
      credits: {
        amount: identitiesBalance,
        usdAmount: '0.0'
      }
    }
  }

  async getBalance(address: string | string[], network: Network): Promise<bigint> {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }

    const wallet = await requireSelectedWallet(this.walletDAO)
    const provider = this.providers.forWallet(wallet.walletId, network)

    return await provider.getBalance(address)
  }

  // One transaction pays many addresses: each recipient is another output, which
  // costs another slice of the per-byte fee rather than another transaction.
  async sendTransaction(
    walletId: string,
    recipients: CoreRecipient[],
    password: string,
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<SendResult> {
    const {result} = await this.sendWithRaw(walletId, password, async () => recipients, source, changeTo)
    return result
  }

  async sendTransactionWithRaw(
    walletId: string,
    recipients: CoreRecipient[],
    password: string,
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<{result: SendResult; rawTx: Uint8Array}> {
    return this.sendWithRaw(walletId, password, async () => recipients, source, changeTo)
  }

  async sendTransactionWithMemo(
    walletId: string,
    toAddress: string,
    amountDuffs: bigint,
    memo: string | null,
    password: string,
  ): Promise<SendResult> {
    const {result} = await this.sendWithRaw(
      walletId,
      password,
      async () => [{address: toAddress, amountDuffs}],
      undefined,
      undefined,
      memo ?? undefined,
    )
    return result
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
  async signTransaction(walletId: string, txHex: string, inputs: SignTransactionInput[], password: string): Promise<string> {
    if (inputs.length === 0) throw new Error('No inputs selected to sign')
    return withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet, seed}) => {
      const transaction = SDKTransaction.fromHex(txHex)
      const signers = await this.signingKeys(wallet)
      const seen = new Set<number>()

      for (const {inputIndex, address} of inputs) {
        if (!Number.isInteger(inputIndex) || inputIndex < 0 || inputIndex >= transaction.inputs.length) {
          throw new Error(`Input ${inputIndex} is not in the transaction`)
        }
        if (seen.has(inputIndex)) throw new Error(`Input ${inputIndex} is listed twice`)
        seen.add(inputIndex)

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
          this.coreTransactionService.signTransactionWithKey(transaction, inputIndex, privateKey, wallet.network)
        } else {
          this.coreTransactionService.signTransaction(transaction, inputIndex, key.path, seed, wallet.network)
        }
      }
      return transaction.hex()
    })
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

  // Recipients are resolved inside the unlock: a DashPay contact's address can
  // take the seed to work out.
  private async send(
    walletId: string,
    password: string,
    resolveRecipients: (wallet: Wallet, seed: Uint8Array) => Promise<CoreRecipient[]>,
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<SendResult> {
    const {result} = await this.sendWithRaw(walletId, password, resolveRecipients, source, changeTo)
    return result
  }

  private async sendWithRaw(
    walletId: string,
    password: string,
    resolveRecipients: (wallet: Wallet, seed: Uint8Array) => Promise<CoreRecipient[]>,
    source?: CoreSpendSource,
    changeTo?: string,
    memo?: string,
  ): Promise<{result: SendResult; rawTx: Uint8Array}> {
    const {tx, inputTotal, changeAddress, recipients, amountDuffs} = await withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet, seed}) => {
      const recipients = await resolveRecipients(wallet, seed)
      const amountDuffs = requireCoreRecipients(recipients)
      const network = wallet.network
      const outputs = recipients.map(recipient => ({
        ...recipient,
        recipientType: this.coreTransactionService.classifyAddress(recipient.address, network),
      }))
      if (changeTo != null) this.coreTransactionService.requireChangeAddress(changeTo, network)
      const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
      const provider = this.providers.forWallet(walletId, network)
      await provider.ensureReady()
      const {coreFeeMultiplier} = this.preferences.general
      const memoPayloadBytes = memo != null && memo.length > 0 ? new TextEncoder().encode(memo).length + 12 : 0
      const {transferInputs, inputTotal, changeAddress, feeDuffs} =
        selectTransferInputs(
          grouped,
          await this.providers.spendableUtxos(walletId, network, source),
          amountDuffs,
          inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, outputs.length, true, memoPayloadBytes),
          source,
          changeTo,
        )

      const tx = await this.coreTransactionService.buildSignedTransfer({
        inputs: transferInputs,
        outputs,
        changeAddress,
        inputTotal,
        feeDuffs,
        seed,
        network,
        memo,
      })
      return {tx, inputTotal, changeAddress, recipients, amountDuffs}
    })

    const rawTx = new Uint8Array(tx.bytes())
    const broadcast = await this.walletSyncService.broadcastTransaction(tx.hex())

    const outputTotal = tx.outputs.reduce((sum, output) => sum + output.satoshis, 0n)
    const actualFee = inputTotal - outputTotal
    const memoOutputs = memo != null && memo.length > 0 ? 1 : 0
    const hasChange = tx.outputs.length > recipients.length + memoOutputs

    return {
      result: {
        txid: broadcast.txid,
        amount: amountDuffs,
        fee: actualFee,
        changeAddress: hasChange ? changeAddress : null,
        peersAcked: broadcast.peersDelivered.length,
      },
      rawTx,
    }
  }
}
