import {Script} from 'dash-core-sdk'
import {net} from 'electron'
import {UTXO} from '../types/UTXO'
import {AddressInfo} from '../types/AddressInfo'
import {WalletProvider} from './WalletProvider'
import {Transaction} from '../types/Transaction'
import {AddressDAO} from '../database/AddressDAO'
import {TransactionDAO} from '../database/TransactionDAO'
import {WalletDAO} from '../database/WalletDAO'
import {dashscanDuffs, dashscanToWalletTransactions} from '../utils/dashscanTransactions'
import {dedupeTransactions} from '../utils/dedupeTransactions'
import {networkMasternode} from '../utils/masternodes'
import {dashscanProposal, isStaleProposal} from '../utils/governance'
import {Proposal, ProposalTally} from '../types/Governance'
import {MasternodeHistory, MasternodeKeyFilter, MasternodeNetworkSnapshot, NetworkMasternode} from '../types/Masternode'
import {GeoIPLookup} from '../types/GeoIP'
import {
  DashscanAddressInfo,
  DashscanBlockReward,
  DashscanChainStats,
  DashscanCursorPage,
  DashscanMasternode,
  DashscanMasternodeStats,
  DashscanPage,
  DashscanProposal,
  DashscanTransaction,
  DashscanUTXO,
  DashscanXpubAddress,
  DashscanXpubSummary,
} from '../types/Dashscan'
import {JsonRequest, JsonRequestError} from '../types/JsonRequest'
import {TxLockStatus} from '../types/TxLockStatus'
import {requestJson} from '../utils/requestJson'
import {Logger} from '../utils/logger'
import {AddressUsage} from '../types/AddressDiscovery'
import {Network} from '../types/Network'
import {ConnectionStatus} from '../types/ConnectionStatus'
import {CORE_ADDRESS_WINDOW} from '../constants/addresses'
import {PENDING_SPEND_TTL_MS} from '../constants/chain'
import {
  DASHSCAN_ADDRESS_CHUNK,
  DASHSCAN_BASE_URLS,
  DASHSCAN_MASTERNODE_FILTER,
  DASHSCAN_REQUEST_TIMEOUT_MS,
  DASHSCAN_RETRY_DELAYS_MS,
  DASHSCAN_STATUS_INTERVAL_MS,
  XPUB_MAX_PAGES,
  XPUB_PAGE_LIMIT,
} from '../constants/dashscan'

const statusCache = new Map<Network, {status: ConnectionStatus, checkedAt: number}>()
const statusProbes = new Set<Network>()

const log = new Logger('dashscan')

export class DashscanWalletProvider implements WalletProvider {
  private request: JsonRequest

  constructor(
    private readonly network: Network,
    private readonly walletId: string,
    private readonly addressDAO: AddressDAO,
    private readonly walletDAO: WalletDAO,
    private readonly transactionDAO: TransactionDAO,
    private readonly geoIP: GeoIPLookup = {countryCode: () => null},
  ) {
    this.request = {
      baseUrl: DASHSCAN_BASE_URLS[network],
      source: 'Dashscan',
      timeoutMs: DASHSCAN_REQUEST_TIMEOUT_MS,
      retryDelaysMs: DASHSCAN_RETRY_DELAYS_MS,
    }
  }

  private chunkAddresses(addresses: string[]): string[][] {
    const chunks: string[][] = []
    for (let i = 0; i < addresses.length; i += DASHSCAN_ADDRESS_CHUNK) {
      chunks.push(addresses.slice(i, i + DASHSCAN_ADDRESS_CHUNK))
    }
    return chunks
  }

  private async addressInfo(addresses: string[]): Promise<DashscanAddressInfo[]> {
    const chunks = await Promise.all(this.chunkAddresses(addresses).map(chunk =>
      requestJson<DashscanAddressInfo[]>(this.request, `/addresses/info?addresses=${chunk.join(',')}`)
    ))
    return chunks.flat()
  }

  // Set at creation and backfilled on login, so its absence is a bug rather
  // than an older wallet format.
  private async requireXpub(): Promise<string> {
    const wallet = await this.walletDAO.getWalletById(this.walletId)
    if (wallet?.coreXpub == null) {
      throw new Error(`Wallet ${this.walletId} has no account xpub — reopen the wallet to derive it`)
    }
    return wallet.coreXpub
  }

  // Pending transactions ride along on the first page only, so the walk has to
  // start without a cursor to see them.
  async getWalletTransactions(): Promise<Transaction[]> {
    const collected = await this.walletTransactionRows()
    const [owned, firstSeen] = await Promise.all([
      this.allWalletAddresses(),
      this.transactionDAO.getFirstSeenTimes(this.walletId),
    ])
    return dedupeTransactions(dashscanToWalletTransactions(collected, this.walletId, owned, firstSeen))
  }

  async getRegisteredPlatformNodeIds(): Promise<Set<string>> {
    const [collected, {resultSet}] = await Promise.all([
      this.xpubTransactionRows(),
      requestJson<DashscanPage<DashscanMasternode>>(this.request, '/masternodes?type=EVO'),
    ])
    const ids = new Set<string>()
    for (const row of resultSet) if (row.platformNodeId != null) ids.add(row.platformNodeId.toLowerCase())
    for (const tx of collected) {
      const nodeId = tx.extraPayload?.platformNodeID
      if (nodeId != null) ids.add(nodeId.toLowerCase())
    }
    return ids
  }

  private xpubRows: Promise<DashscanTransaction[]> | null = null
  private walletRows: Promise<DashscanTransaction[]> | null = null

  private xpubTransactionRows(): Promise<DashscanTransaction[]> {
    return this.xpubRows ??= this.fetchXpubTransactionRows()
  }

  private walletTransactionRows(): Promise<DashscanTransaction[]> {
    return this.walletRows ??= this.fetchWalletTransactionRows()
  }

  // A ProRegTx's payout and change touch the core xpub, so the platform check
  // does not need a request per DashPay address.
  private async fetchXpubTransactionRows(): Promise<DashscanTransaction[]> {
    const xpub = await this.requireXpub()
    const collected: DashscanTransaction[] = []
    let cursor: string | null = null

    for (let page = 0; page < XPUB_MAX_PAGES; page++) {
      const {resultSet, pagination}: DashscanCursorPage<DashscanTransaction> =
        await requestJson<DashscanCursorPage<DashscanTransaction>>(this.request, '/xpub/transactions', {
          xpub,
          gap_limit: CORE_ADDRESS_WINDOW.gapLimit,
          limit: XPUB_PAGE_LIMIT,
          ...(cursor != null ? {cursor} : {}),
        })

      collected.push(...resultSet)
      if (pagination.nextCursor == null || pagination.nextCursor === cursor) break
      cursor = pagination.nextCursor
    }
    return collected
  }

  private async pagedTransactions(path: string, maxPages = XPUB_MAX_PAGES): Promise<DashscanTransaction[]> {
    const collected: DashscanTransaction[] = []
    for (let page = 1; page <= maxPages; page++) {
      const {resultSet} = await requestJson<DashscanPage<DashscanTransaction>>(
        this.request, `${path}?page=${page}&limit=${XPUB_PAGE_LIMIT}&order=desc`)
      collected.push(...resultSet)
      if (resultSet.length < XPUB_PAGE_LIMIT) break
    }
    return collected
  }

  private async fetchWalletTransactionRows(): Promise<DashscanTransaction[]> {
    const collected = [...await this.xpubTransactionRows()]
    const used = (await this.addressInfo(await this.dashPayAddresses())).filter(info => info.txCount > 0)
    for (const {address} of used) {
      collected.push(...await this.pagedTransactions(`/address/${address}/transactions`))
    }
    return collected
  }

  // No wallet-wide endpoint carries per-address balance or tx count.
  async getAddressInfos(addresses: string[]): Promise<AddressInfo[]> {
    if (addresses.length === 0) return []

    const [utxos, transactions] = await Promise.all([this.getWalletUtxos(), this.getWalletTransactions()])

    const balances = new Map<string, bigint>()
    for (const utxo of utxos) {
      balances.set(utxo.address, (balances.get(utxo.address) ?? 0n) + utxo.satoshis)
    }

    // One transaction touching an address on both sides still counts once.
    const counts = new Map<string, number>()
    for (const transaction of transactions) {
      const touched = new Set<string>()
      for (const input of transaction.vin) if (input.addr !== '') touched.add(input.addr)
      for (const output of transaction.vout) if (output.address !== '') touched.add(output.address)
      for (const address of touched) counts.set(address, (counts.get(address) ?? 0) + 1)
    }

    return addresses.map(address => ({
      address,
      balance: balances.get(address) ?? 0n,
      txCount: counts.get(address) ?? 0,
    }))
  }

  // Summed over the server's own gap walk, and includes unconfirmed outputs.
  async getWalletBalance(): Promise<bigint> {
    const xpub = await this.requireXpub()
    const {balance} = await requestJson<DashscanXpubSummary>(this.request, '/xpub', {
      xpub,
      gap_limit: CORE_ADDRESS_WINDOW.gapLimit,
    })

    return BigInt(balance) + await this.getBalance(await this.dashPayAddresses())
  }

  async getBalance(address: string | string[]): Promise<bigint> {
    const addresses = Array.isArray(address) ? address : [address]
    if (addresses.length === 0) return 0n

    const infos = await this.addressInfo(addresses)
    return infos.reduce((sum, info) => sum + BigInt(info.balance), 0n)
  }

  async getTransactionByHash(txId: string): Promise<Transaction> {
    const tx = await requestJson<DashscanTransaction>(this.request, `/transaction/${txId}`)

    const [owned, firstSeen] = await Promise.all([
      this.allWalletAddresses(),
      this.transactionDAO.getFirstSeenTimes(this.walletId),
    ])
    const [transaction] = dashscanToWalletTransactions([tx], this.walletId, owned, firstSeen)
    return transaction
  }

  // The server's gap walk decides the address set, so this sees coins on an
  // index our local window has not derived yet.
  async getWalletUtxos(): Promise<UTXO[]> {
    const xpub = await this.requireXpub()
    const collected: DashscanUTXO[] = []

    for (let page = 1; ; page++) {
      const {resultSet, pagination} = await requestJson<DashscanPage<DashscanUTXO>>(this.request, '/xpub/utxo', {
        xpub,
        gap_limit: CORE_ADDRESS_WINDOW.gapLimit,
        page,
        limit: XPUB_PAGE_LIMIT,
      })

      collected.push(...resultSet)
      if (resultSet.length < XPUB_PAGE_LIMIT || collected.length >= pagination.total) break
    }
    const dashPayUtxos = await Promise.all(this.chunkAddresses(await this.dashPayAddresses()).map(chunk =>
      requestJson<DashscanUTXO[]>(this.request, `/addresses/utxo?addresses=${chunk.join(',')}`)))
    collected.push(...dashPayUtxos.flat())

    // Dashscan keeps listing an outpoint as unspent until it indexes the
    // transaction that spent it, so a second send within that window would
    // reselect the same coins and every peer would drop it as a conflict.
    const [spends, lockedOutpoints] = await Promise.all([
      this.transactionDAO.getPendingSpends(this.walletId, Date.now() - PENDING_SPEND_TTL_MS),
      this.transactionDAO.getLockedOutpoints(this.walletId),
    ])
    const spent = new Set(spends.map(({txid, vout}) => `${txid}:${vout}`))
    const locked = new Set(lockedOutpoints.map(({txid, vout}) => `${txid}:${vout}`))

    return collected
      .filter(utxo => utxo.prevTxHash != null && utxo.vOutIndex != null && utxo.scriptPubKeyHex != null)
      .filter(utxo => !spent.has(`${utxo.prevTxHash}:${utxo.vOutIndex}`))
      .map(utxo => ({
        address: utxo.address ?? '',
        txId: utxo.prevTxHash as string,
        vOut: utxo.vOutIndex as number,
        satoshis: BigInt(utxo.amount ?? '0'),
        script: Script.fromHex(utxo.scriptPubKeyHex as string),
        height: utxo.blockHeight ?? 0,
        timestamp: utxo.timestamp != null ? new Date(utxo.timestamp) : null,
        confirmations: utxo.confirmations ?? 0,
        isLocked: locked.has(`${utxo.prevTxHash}:${utxo.vOutIndex}`),
      }))
  }

  async ensureReady(): Promise<void> {
    const response = await net.fetch(`${this.request.baseUrl}/status`, {
      signal: AbortSignal.timeout(DASHSCAN_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`Dashscan status request failed (${response.status})`)
  }

  async ensureReadyToList(): Promise<void> {
    return this.ensureReady()
  }

  // The renderer polls this every second, so it answers from cache and leaves
  // the probe running detached.
  async getConnectionStatus(): Promise<ConnectionStatus> {
    const cached = statusCache.get(this.network)
    const stale = cached == null || Date.now() - cached.checkedAt >= DASHSCAN_STATUS_INTERVAL_MS

    if (stale && !statusProbes.has(this.network)) void this.refreshConnectionStatus()

    return cached?.status ?? 'connecting'
  }

  // A failed probe still stamps checkedAt, or an indexer that is down would be
  // re-probed on every poll.
  private async refreshConnectionStatus(): Promise<void> {
    statusProbes.add(this.network)

    let status: ConnectionStatus
    try {
      await this.ensureReady()
      status = 'online'
    } catch (err) {
      // 'unavailable' is all the renderer gets, and the probe is the only thing
      // that ever saw the reason.
      log.warn(`${this.network}: indexer probe failed:`, err)
      status = 'unavailable'
    }

    statusCache.set(this.network, {status, checkedAt: Date.now()})
    statusProbes.delete(this.network)
  }

  async getTxLockStatus(txid: string): Promise<TxLockStatus> {
    try {
      const tx = await requestJson<DashscanTransaction>(this.request, `/transaction/${txid}`)
      return {
        instantLocked: tx.instantLock != null,
        chainlocked: tx.chainLocked === true,
        confirmed: (tx.confirmations ?? 0) > 0,
      }
    } catch (err) {
      // 404 is the indexer saying it has never seen the transaction, the same
      // claim the local store makes. Any other failure is not an answer at all.
      if ((err as JsonRequestError).status === 404) {
        return {instantLocked: false, chainlocked: false, confirmed: false}
      }
      throw err
    }
  }

  async nextUnusedAddress(exclude: Set<string> = new Set()): Promise<string> {
    const { receiving } = await this.addressDAO.getAddressesByWalletId(this.walletId)
    if (receiving.length === 0) throw new Error('Wallet has no receiving addresses')

    const unused = receiving.find(a => !a.isUsed && !exclude.has(a.address))
    return (unused ?? receiving[receiving.length - 1]).address
  }

  // Only branch, index and usage are kept: a server-supplied address string
  // would let a compromised indexer seed the wallet with one we cannot spend.
  async scanAddressUsage(gapLimit: number): Promise<AddressUsage[] | null> {
    const xpub = await this.requireXpub()
    const usage: AddressUsage[] = []

    for (let page = 1; ; page++) {
      const {resultSet, pagination} = await requestJson<DashscanPage<DashscanXpubAddress>>(this.request,
        '/xpub/addresses',
        {xpub, gap_limit: gapLimit, page, limit: XPUB_PAGE_LIMIT},
      )

      usage.push(...resultSet.map(entry => ({
        isChange: entry.branch === 1,
        index: entry.index,
        isUsed: entry.used,
      })))

      if (resultSet.length < XPUB_PAGE_LIMIT || usage.length >= pagination.total) break
    }

    return usage
  }

  async getUsedAddresses(addresses: string[]): Promise<string[]> {
    if (addresses.length === 0) return []

    const infos = await this.addressInfo(addresses)
    return infos.filter(info => info.txCount > 0).map(info => info.address)
  }

  countryCode(serviceAddress: string | null): string | null {
    return this.geoIP.countryCode(serviceAddress)
  }

  // Without a limit the endpoint answers every match in one page.
  async getMasternodes(filter: MasternodeKeyFilter, values: string[]): Promise<NetworkMasternode[]> {
    const pages = await Promise.all(this.chunkAddresses(values).map(chunk =>
      requestJson<DashscanPage<DashscanMasternode>>(this.request, `/masternodes?${DASHSCAN_MASTERNODE_FILTER[filter]}=${chunk.join(',')}`)
    ))
    return pages.flatMap(({resultSet}) => resultSet.map(row => {
      const node = networkMasternode(row)
      return {...node, countryCode: node.countryCode ?? this.geoIP.countryCode(node.serviceAddress)}
    }))
  }

  async getMasternodeSnapshot(): Promise<MasternodeNetworkSnapshot | null> {
    const [stats, chain] = await Promise.all([
      requestJson<DashscanMasternodeStats>(this.request, '/masternodes/stats'),
      requestJson<DashscanChainStats>(this.request, '/chain/stats'),
    ])
    const reward = chain.latestHeight == null
      ? null
      : await requestJson<DashscanBlockReward>(this.request, `/blocks/${chain.latestHeight}/reward`)
    return {
      total: stats.regular + stats.evo,
      regular: stats.regular,
      evo: stats.evo,
      regularEnabled: stats.regularEnabled,
      evoEnabled: stats.evoEnabled,
      blockTimeMs: chain.blockTime,
      masternodeRewardDuffs: reward?.masternode == null ? null : BigInt(reward.masternode),
      platformRewardDuffs: reward?.platform == null ? null : BigInt(reward.platform),
    }
  }

  async getMasternodeHistory(proTxHash: string, payeeAddress?: string | null): Promise<MasternodeHistory> {
    const hash = proTxHash.toLowerCase()
    // Display history: three newest pages avoid walking hundreds of thousands of rows.
    const rows = await this.pagedTransactions(`/masternode/${hash}/transactions`, 3)
    const addresses = new Set(payeeAddress?.split(',').map(address => address.trim()).filter(Boolean) ?? [])
    const payouts: MasternodeHistory['payouts'] = []
    const providerTransactions: MasternodeHistory['providerTransactions'] = []
    for (const tx of rows) {
      const time = tx.timestamp == null ? 0 : Math.floor(Date.parse(tx.timestamp) / 1000)
      const blockHeight = tx.blockHeight ?? 0
      if (tx.type === 'COINBASE') {
        const amountDuffs = (tx.vOut ?? [])
          .filter(output => output.address != null && addresses.has(output.address))
          .reduce((sum, output) => sum + dashscanDuffs(output.value), 0n)
        if (amountDuffs > 0n) payouts.push({txid: tx.hash, blockHeight, time, amountDuffs})
      } else if (tx.type?.startsWith('PROVIDER_')) {
        const matches = tx.type === 'PROVIDER_REGISTRATION'
          ? tx.hash.toLowerCase() === hash
          : tx.extraPayload?.proTxHash?.toLowerCase() === hash
        if (matches) providerTransactions.push({txid: tx.hash, type: tx.type, blockHeight, time})
      }
    }
    return {proTxHash: hash, payouts, providerTransactions}
  }

  // Each list answer carries the live payout, so there is nothing to follow.
  async watchMasternodes(): Promise<string[]> {
    return []
  }

  // The endpoint serves triggers and long-ended proposals as well.
  async getProposals(): Promise<Proposal[]> {
    const now = Math.floor(Date.now() / 1000)
    return (await this.proposalRows()).map(dashscanProposal).filter(proposal => !isStaleProposal(proposal, now, this.network))
  }

  async getProposalTally(proposalHash: string): Promise<ProposalTally> {
    const row = (await this.proposalRows()).find(({hash}) => hash === proposalHash)
    if (row == null) throw new Error(`Unknown proposal ${proposalHash}`)
    return {yes: row.yesCount, no: row.noCount, abstain: row.abstainCount}
  }

  async getProposalVotes(): Promise<null> {
    return null
  }

  // Every read asks Dashscan afresh.
  async refreshGovernance(): Promise<void> {}

  private async proposalRows(): Promise<DashscanProposal[]> {
    const rows = await requestJson<DashscanProposal[]>(this.request, '/governance/proposals')
    return rows.filter(({objectType}) => objectType === 'Proposal')
  }

  // A provider instance serves one operation, and getTransactions runs once per
  // address within it.
  private ownedAddresses: Promise<string[]> | null = null

  private allWalletAddresses(): Promise<string[]> {
    this.ownedAddresses ??= this.addressDAO.getAddressesByWalletId(this.walletId)
      .then(grouped => [...grouped.change, ...grouped.receiving, ...grouped.dashPay ?? []].map(({address}) => address))
    return this.ownedAddresses
  }

  // Our DashPay chains sit outside the BIP-44 branches the xpub endpoints walk.
  private async dashPayAddresses(): Promise<string[]> {
    const {dashPay = []} = await this.addressDAO.getAddressesByWalletId(this.walletId)
    return dashPay.map(({address}) => address)
  }
}
