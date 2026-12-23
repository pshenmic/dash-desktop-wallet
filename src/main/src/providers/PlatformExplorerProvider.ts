import {
  PLATFORM_EXPLORER_BASE_URLS,
  PLATFORM_EXPLORER_PAGE_LIMIT,
  PLATFORM_EXPLORER_REQUEST_TIMEOUT_MS,
  PLATFORM_EXPLORER_RETRY_DELAYS_MS,
} from '../constants/platformExplorer'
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
  identityTransactionToPlatformTransaction,
} from '../utils/platformExplorerTransactions'
import {requestJson} from '../utils/requestJson'

// Not a WalletProvider and never reaches forWallet(): L2 history has one source,
// and the index is unproven, so it feeds what is rendered, never what is signed.
export class PlatformExplorerProvider {
  private request: JsonRequest

  constructor(network: Network) {
    this.request = {
      baseUrl: PLATFORM_EXPLORER_BASE_URLS[network],
      source: 'Platform explorer',
      timeoutMs: PLATFORM_EXPLORER_REQUEST_TIMEOUT_MS,
      retryDelaysMs: PLATFORM_EXPLORER_RETRY_DELAYS_MS,
    }
  }

  // The endpoint takes a list, but it answers with the net across the whole
  // list and no address at all once a transition touched more than one of them —
  // which is every move between two of ours. An address the indexer has never
  // seen is dropped, not rejected.
  async addressTransitionPage(
    address: string,
    page: number,
    walletId: string,
  ): Promise<PlatformExplorerPage<PlatformTransaction>> {
    const {resultSet, pagination} = await requestJson<PlatformExplorerPage<PlatformExplorerAddressTransition>>(
      this.request,
      `/platformAddresses/transitions?page=${page}&limit=${PLATFORM_EXPLORER_PAGE_LIMIT}&order=desc`,
      {addresses: [address]},
    )
    return {
      resultSet: resultSet.map(row => addressTransitionToPlatformTransaction(row, walletId)),
      pagination,
    }
  }

  // The transition itself, which no list endpoint carries: a shielded one says
  // nothing to an address walk beyond the surplus it sent back.
  async transition(hash: string): Promise<PlatformExplorerTransition> {
    return requestJson<PlatformExplorerTransition>(this.request, `/transaction/${hash}`)
  }

  async identityTransitionPage(
    identifier: string,
    page: number,
    walletId: string,
  ): Promise<PlatformExplorerPage<PlatformTransaction>> {
    const {resultSet, pagination} = await requestJson<PlatformExplorerPage<PlatformExplorerIdentityTransaction>>(
      this.request,
      `/identity/${identifier}/transactions?page=${page}&limit=${PLATFORM_EXPLORER_PAGE_LIMIT}&order=desc`,
    )
    return {
      resultSet: resultSet.map(row => identityTransactionToPlatformTransaction(row, identifier, walletId)),
      pagination,
    }
  }
}
