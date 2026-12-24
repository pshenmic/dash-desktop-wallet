import { API } from '@renderer/api'
import type { MasternodeRewardsSummaryDto, MasternodeWithdrawalDto } from '@renderer/api/types'
import {
  MASTERNODE_REFRESH_MS,
} from '@renderer/constants/masternodes'
import {
  MASTERNODE_REWARDS_ERROR,
  MASTERNODE_REWARDS_NAMESPACE,
  MASTERNODE_WITHDRAWALS_ERROR,
  MASTERNODE_WITHDRAWALS_NAMESPACE,
} from '@renderer/constants/masternodeEnhancements'
import { invalidateAsyncCache, prefetchAsyncCache, useAsyncWithCache } from './useAsyncWithCache'

const EMPTY_SUMMARY: MasternodeRewardsSummaryDto = {
  items: [],
  totalCredits: 0n,
  totalClaimableCredits: 0n,
  withdrawableCount: 0,
}

function withdrawalsKey(walletId: string, proTxHash?: string | null): string {
  return proTxHash ? `${walletId}:${proTxHash.toLowerCase()}` : walletId
}

export function useMasternodeRewards(walletId: string) {
  const { data, loading, err } = useAsyncWithCache<MasternodeRewardsSummaryDto>(
    MASTERNODE_REWARDS_NAMESPACE,
    walletId,
    () => API.getMasternodeRewardsSummary(walletId),
    EMPTY_SUMMARY,
    { errorMessage: MASTERNODE_REWARDS_ERROR, refreshIntervalMs: MASTERNODE_REFRESH_MS },
  )
  return { summary: data, loading, err }
}

export function refreshMasternodeRewards(walletId: string): Promise<void> {
  invalidateAsyncCache(MASTERNODE_REWARDS_NAMESPACE, walletId)
  return prefetchAsyncCache(MASTERNODE_REWARDS_NAMESPACE, walletId, () => API.getMasternodeRewardsSummary(walletId))
}

export function useMasternodeWithdrawals(walletId: string, proTxHash?: string | null) {
  const key = withdrawalsKey(walletId, proTxHash)
  const { data, loading, err } = useAsyncWithCache<MasternodeWithdrawalDto[]>(
    MASTERNODE_WITHDRAWALS_NAMESPACE,
    key,
    () => API.getMasternodeWithdrawals(walletId, proTxHash),
    [],
    { errorMessage: MASTERNODE_WITHDRAWALS_ERROR },
  )
  return { withdrawals: data, loading, err }
}

export function refreshMasternodeWithdrawals(walletId: string, proTxHash?: string | null): Promise<void> {
  const key = withdrawalsKey(walletId, proTxHash)
  invalidateAsyncCache(MASTERNODE_WITHDRAWALS_NAMESPACE, key)
  if (proTxHash != null) {
    invalidateAsyncCache(MASTERNODE_WITHDRAWALS_NAMESPACE, walletId)
  }
  return prefetchAsyncCache(MASTERNODE_WITHDRAWALS_NAMESPACE, key, () => API.getMasternodeWithdrawals(walletId, proTxHash))
}
