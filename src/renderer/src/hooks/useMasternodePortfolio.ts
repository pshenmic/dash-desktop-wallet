import { useMemo } from 'react'
import { API } from '@renderer/api'
import type { MasternodeHistoryDto, Network, WalletHistory } from '@renderer/api/types'
import { MASTERNODE_HISTORY_NAMESPACE, REGISTERING_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import {
  EMPTY_TENURE_LOOKUP,
  PORTFOLIO_TENURE_CACHE_NAMESPACE,
  PORTFOLIO_TRANSACTIONS_CACHE_NAMESPACE,
} from '@renderer/constants/masternodeStats'
import { EMPTY_WALLET_HISTORY } from '@renderer/constants/platformTransactions'
import { useAuth } from '@renderer/contexts/AuthContext'
import type {
  PortfolioTenureLookupResult,
  UseMasternodePortfolioOptions,
  UseMasternodePortfolioResult,
} from '@renderer/types/MasternodeStats'
import {
  attributePortfolioRewards,
  buildPortfolioYieldMix,
  computeNextPayout,
  computePortfolioProjection,
  extractRegistrationTimeMsFromHistory,
  resolvePortfolioTenure,
  resolveTopPortfolioNode,
  selectOldestPortfolioNode,
  summarizeWalletMasternodes,
} from '@renderer/utils/masternodeStatsView'
import { useWalletAddressSet } from './useAdresses'
import { setAsyncCache, useAsyncWithCache } from './useAsyncWithCache'
import { useMasternodes } from './useMasternodes'
import { useMasternodeStats } from './useMasternodeStats'
import { useNow } from './useNow'
import { useReceiveRequests } from './useReceiveRequests'

async function fetchPortfolioTenureFallback(
  walletId: string,
  proTxHash: string,
  network: Network | null,
): Promise<PortfolioTenureLookupResult> {
  const history = await API.getMasternodeHistory(walletId, proTxHash).catch(() => null)
  if (history !== null) {
    setAsyncCache(MASTERNODE_HISTORY_NAMESPACE, `${walletId}:${proTxHash}`, history)
    const fromHistory = extractRegistrationTimeMsFromHistory(history)
    if (fromHistory !== null) {
      return { registrationMs: fromHistory, history }
    }
  }
  if (network !== null) {
    const tx = await API.getTransactionByHash(proTxHash, network).catch(() => null)
    if (tx != null) {
      const date = tx.date instanceof Date ? tx.date : new Date(tx.date)
      const ms = date.getTime()
      if (Number.isFinite(ms) && ms > 0) {
        return { registrationMs: ms, history }
      }
    }
  }
  return { registrationMs: null, history }
}

export function useMasternodePortfolio(
  walletId: string,
  options: UseMasternodePortfolioOptions = {},
): UseMasternodePortfolioResult {
  const { status } = useAuth()
  const network = options.network !== undefined ? options.network : (status?.network ?? null)
  const tipHeight = options.tipHeight !== undefined ? options.tipHeight : (status?.walletSync.tipHeight ?? null)
  const resolveTenureEnabled = options.resolveTenure !== false

  const { nodes, discovered, loading: nodesLoading } = useMasternodes(walletId)
  const { stats, loading: statsLoading } = useMasternodeStats(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const now = useNow()

  const { data: txHistory, loading: transactionsLoading } = useAsyncWithCache<WalletHistory>(
    PORTFOLIO_TRANSACTIONS_CACHE_NAMESPACE,
    walletId,
    () => API.getTransactions(walletId),
    EMPTY_WALLET_HISTORY,
  )

  const oldestNode = useMemo(
    () => selectOldestPortfolioNode(nodes, walletAddresses),
    [nodes, walletAddresses],
  )

  const syncTenure = useMemo(
    () => resolvePortfolioTenure({
      nodes,
      stats,
      coreTransactions: txHistory.core,
      tipHeight,
      nowMs: now,
      walletAddresses,
    }),
    [nodes, stats, txHistory.core, tipHeight, now, walletAddresses],
  )

  const needsTenureLookup = resolveTenureEnabled
    && oldestNode !== null
    && oldestNode.status !== REGISTERING_MASTERNODE_STATUS
    && syncTenure.status !== 'ready'

  const tenureCacheKey = needsTenureLookup && oldestNode !== null
    ? `${walletId}:${network ?? 'mainnet'}:${oldestNode.proTxHash}`
    : undefined

  const { data: tenureLookup, loading: tenureLookupLoading } = useAsyncWithCache<PortfolioTenureLookupResult>(
    PORTFOLIO_TENURE_CACHE_NAMESPACE,
    tenureCacheKey,
    () => fetchPortfolioTenureFallback(walletId, oldestNode!.proTxHash, network),
    EMPTY_TENURE_LOOKUP,
  )

  const historiesByProTxHash = useMemo(() => {
    const map = new Map<string, MasternodeHistoryDto>()
    if (tenureLookup.history !== null) {
      map.set(tenureLookup.history.proTxHash, tenureLookup.history)
    }
    return map
  }, [tenureLookup.history])

  const summary = useMemo(
    () => summarizeWalletMasternodes(nodes, walletAddresses),
    [nodes, walletAddresses],
  )

  const yieldMix = useMemo(
    () => buildPortfolioYieldMix(nodes, stats, walletAddresses),
    [nodes, stats, walletAddresses],
  )

  const projection = useMemo(
    () => computePortfolioProjection(nodes, stats, walletAddresses),
    [nodes, stats, walletAddresses],
  )

  const attribution = useMemo(
    () => attributePortfolioRewards(nodes, txHistory.core, walletAddresses, historiesByProTxHash),
    [nodes, txHistory.core, walletAddresses, historiesByProTxHash],
  )

  const nextPayout = useMemo(
    () => computeNextPayout(nodes, stats, now, {
      walletAddresses,
      labelsByAddress,
      lastPaidByProTxHash: attribution.lastPaidByProTxHash,
    }),
    [nodes, stats, now, walletAddresses, labelsByAddress, attribution.lastPaidByProTxHash],
  )

  const topNode = useMemo(
    () => resolveTopPortfolioNode(nodes, stats, attribution, walletAddresses, labelsByAddress),
    [nodes, stats, attribution, walletAddresses, labelsByAddress],
  )

  const tenure = useMemo(
    () => (syncTenure.status === 'ready'
      ? syncTenure
      : resolvePortfolioTenure({
        nodes,
        stats,
        coreTransactions: txHistory.core,
        tipHeight,
        nowMs: now,
        walletAddresses,
        historiesByProTxHash,
        fallbackRegistrationMs: tenureLookup.registrationMs,
        fallbackLoading: needsTenureLookup && tenureLookupLoading,
      })),
    [
      syncTenure,
      nodes,
      stats,
      txHistory.core,
      tipHeight,
      now,
      walletAddresses,
      historiesByProTxHash,
      tenureLookup.registrationMs,
      needsTenureLookup,
      tenureLookupLoading,
    ],
  )

  return {
    nodes,
    discovered,
    nodesLoading,
    stats,
    statsLoading,
    coreTransactions: txHistory.core,
    transactionsLoading,
    summary,
    projection,
    nextPayout,
    yieldMix,
    topNode,
    tenure,
    now,
  }
}
