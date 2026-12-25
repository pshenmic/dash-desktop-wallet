import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MasternodeDto } from '@renderer/api/types'
import {
  MASTERNODE_CACHE_NAMESPACE,
  MASTERNODE_LOAD_ERROR,
  MASTERNODE_REFRESH_MS,
} from '@renderer/constants/masternodes'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useAsyncWithCache } from '@renderer/hooks/useAsyncWithCache'
import {
  collectMasternodeAddressRoles,
  type MasternodeAddressRole,
} from '@renderer/utils/masternodeAddressRoles'
import {
  mergePendingMasternodes,
  readPendingMasternodes,
  subscribePendingMasternodes,
} from '@renderer/utils/pendingMasternodes'
import {
  applyPendingDissolves,
  readPendingDissolves,
  subscribePendingDissolves,
} from '@renderer/utils/sharedDissolve'

export function useMasternodeAddressLabels(
  walletId: string | undefined,
): ReadonlyMap<string, MasternodeAddressRole[]> {
  const walletAddresses = useWalletAddressSet(walletId)
  const { data } = useAsyncWithCache<MasternodeDto[] | null>(
    MASTERNODE_CACHE_NAMESPACE,
    walletId,
    () => API.getMasternodes(walletId!),
    null,
    { errorMessage: MASTERNODE_LOAD_ERROR, refreshIntervalMs: MASTERNODE_REFRESH_MS },
  )
  const [pendingVersion, setPendingVersion] = useState(0)

  useEffect(() => {
    const unsubPending = subscribePendingMasternodes(() => setPendingVersion(version => version + 1))
    const unsubDissolve = subscribePendingDissolves(() => setPendingVersion(version => version + 1))
    return () => {
      unsubPending()
      unsubDissolve()
    }
  }, [])

  return useMemo(() => {
    if (walletId === undefined) return new Map<string, MasternodeAddressRole[]>()
    const nodes = applyPendingDissolves(
      mergePendingMasternodes(data, readPendingMasternodes(walletId)),
      readPendingDissolves(walletId),
    )
    return collectMasternodeAddressRoles(nodes, walletAddresses)
  }, [walletId, data, pendingVersion, walletAddresses])
}
