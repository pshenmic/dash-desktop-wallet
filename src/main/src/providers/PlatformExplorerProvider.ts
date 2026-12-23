import {
  PLATFORM_EXPLORER_BASE_URLS,
  PLATFORM_EXPLORER_MAX_PAGES,
  PLATFORM_EXPLORER_PAGE_LIMIT,
  PLATFORM_EXPLORER_REQUEST_TIMEOUT_MS,
  PLATFORM_EXPLORER_RETRY_DELAYS_MS,
} from '../constants/platformExplorer'
import {PlatformTransactionDAO} from '../database/PlatformTransactionDAO'
import {JsonRequest} from '../types/JsonRequest'
import {Network} from '../types/Network'
import {
  PlatformExplorerAddressTransition,
  PlatformExplorerIdentityTransaction,
  PlatformExplorerPage,
  PlatformExplorerTransition,
} from '../types/PlatformExplorer'
import {PlatformTransaction} from '../types/PlatformTransaction'
import {
  addressTransitionToPlatformTransaction,
  identityTransactionsSource,
  identityTransactionToPlatformTransaction,
} from '../utils/platformExplorerTransactions'
import {requestJson} from '../utils/requestJson'

// Not a WalletProvider and never reaches forWallet(): L2 history has one source,
// and the index is unproven, so it feeds what is rendered, never what is signed.
export class PlatformExplorerProvider {
  private request: JsonRequest
  private transactionDAO: PlatformTransactionDAO

  constructor(network: Network, transactionDAO: PlatformTransactionDAO) {
    this.request = {
      baseUrl: PLATFORM_EXPLORER_BASE_URLS[network],
      source: 'Platform explorer',
      timeoutMs: PLATFORM_EXPLORER_REQUEST_TIMEOUT_MS,
      retryDelaysMs: PLATFORM_EXPLORER_RETRY_DELAYS_MS,
    }
    this.transactionDAO = transactionDAO
  }

  // One address per walk, like an identity. The endpoint takes a list, but it
  // answers with the net across the whole list and no address at all once a
  // transition touched more than one of them — which is every move between two
  // of ours. An address the indexer has never seen is dropped, not rejected.
  async addressTransactions(address: string, walletId: string): Promise<boolean> {
    return this.walk<PlatformExplorerAddressTransition>(
      walletId,
      address,
      page => requestJson(
        this.request,
        `/platformAddresses/transitions?page=${page}&limit=${PLATFORM_EXPLORER_PAGE_LIMIT}&order=desc`,
        {addresses: [address]},
      ),
      row => row.hash,
      rows => rows.map(row => addressTransitionToPlatformTransaction(row, walletId)),
    )
  }

  // The transition itself, which no list endpoint carries: a shielded one says
  // nothing to an address walk beyond the surplus it sent back.
  async transition(hash: string): Promise<PlatformExplorerTransition> {
    return requestJson<PlatformExplorerTransition>(this.request, `/transaction/${hash}`)
  }

  // A refresh reads only the newest page and whatever pages new transitions
  // pushed onto it. Returns true when older pages are still missing and should
  // be backfilled separately, without holding the refresh.
  async identityTransactions(identifier: string, walletId: string): Promise<boolean> {
    const source = identityTransactionsSource(identifier)
    const known = await this.transactionDAO.getKnownHashes(walletId, source)
    const before = known.size
    let total = -1

    for (let page = 1; page <= PLATFORM_EXPLORER_MAX_PAGES; page++) {
      const {resultSet, pagination} = await this.readIdentityPage(identifier, page)
      if (pagination.total >= 0) total = pagination.total
      const hadKnown = resultSet.some(row => known.has(row.hash))
      if (resultSet.length > 0) {
        await this.transactionDAO.upsertTransactions(
          source,
          resultSet.map(row => identityTransactionToPlatformTransaction(row, identifier, walletId)),
        )
      }
      for (const row of resultSet) known.add(row.hash)
      if (resultSet.length < PLATFORM_EXPLORER_PAGE_LIMIT) return false
      if (before === 0 || hadKnown) return total < 0 || known.size < total
    }

    return true
  }

  // Continues the identity walk from its stored frontier, one page at a time.
  // The page comes from the number of stored rows, so a refresh inserting new
  // transitions at the top cannot make it skip older ones.
  async backfillIdentityTransactions(identifier: string, walletId: string): Promise<boolean> {
    const source = identityTransactionsSource(identifier)

    for (let pages = 0; pages < PLATFORM_EXPLORER_MAX_PAGES; pages++) {
      const count = await this.transactionDAO.countTransactions(walletId, source)
      const page = Math.floor(count / PLATFORM_EXPLORER_PAGE_LIMIT) + 1
      const {resultSet, pagination} = await this.readIdentityPage(identifier, page)
      if (resultSet.length > 0) {
        await this.transactionDAO.upsertTransactions(
          source,
          resultSet.map(row => identityTransactionToPlatformTransaction(row, identifier, walletId)),
        )
      }
      if (resultSet.length < PLATFORM_EXPLORER_PAGE_LIMIT) return false
      const after = await this.transactionDAO.countTransactions(walletId, source)
      if (pagination.total >= 0 && (page * PLATFORM_EXPLORER_PAGE_LIMIT >= pagination.total
        || after >= pagination.total)) return false
      if (after === count) return false
    }

    return true
  }

  private readIdentityPage(
    identifier: string,
    page: number,
  ): Promise<PlatformExplorerPage<PlatformExplorerIdentityTransaction>> {
    return requestJson(
      this.request,
      `/identity/${identifier}/transactions?page=${page}&limit=${PLATFORM_EXPLORER_PAGE_LIMIT}&order=desc`,
    )
  }

  // An empty result set reports a total of -1, so the walk ends on a short page
  // instead of on the count. Rows come newest first.
  private async walk<T>(
    walletId: string,
    source: string,
    read: (page: number) => Promise<PlatformExplorerPage<T>>,
    hashOf: (row: T) => string,
    convert: (rows: T[]) => PlatformTransaction[],
  ): Promise<boolean> {
    const known = await this.transactionDAO.getKnownHashes(walletId, source)
    let total = -1

    for (let page = 1; page <= PLATFORM_EXPLORER_MAX_PAGES; page++) {
      const {resultSet, pagination} = await read(page)
      if (pagination.total >= 0) total = pagination.total
      const fresh = resultSet.filter(row => !known.has(hashOf(row)))
      // Stored rows are written again: a transition read before its block was
      // indexed carries neither height nor status until a page repeats it.
      if (resultSet.length > 0) await this.transactionDAO.upsertTransactions(source, convert(resultSet))
      for (const row of resultSet) known.add(hashOf(row))
      if (resultSet.length < PLATFORM_EXPLORER_PAGE_LIMIT) return false
      if (total >= 0 && page * PLATFORM_EXPLORER_PAGE_LIMIT >= total) return false
      // A partial backfill knows fewer rows than the total, so a known page
      // cannot end the walk until the missing older pages have been read.
      if (fresh.length === 0 && (total < 0 || known.size >= total)) return false
    }

    return true
  }
}
