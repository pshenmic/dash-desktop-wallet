import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type {
  WalletConnectPendingRequestDto,
  WalletConnectSessionDto,
  WalletConnectStatusDto,
} from '@renderer/api/types'
import { WALLETCONNECT_POLL_INTERVAL_MS } from '@renderer/constants/walletConnect'
import type { WalletConnectIdentityOption } from '@renderer/types/WalletConnect'

export interface UseWalletConnectResult {
  status: WalletConnectStatusDto | null
  sessions: WalletConnectSessionDto[]
  pendingRequests: WalletConnectPendingRequestDto[]
  identities: WalletConnectIdentityOption[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export function useWalletConnect(walletId: string): UseWalletConnectResult {
  const [status, setStatus] = useState<WalletConnectStatusDto | null>(null)
  const [sessions, setSessions] = useState<WalletConnectSessionDto[]>([])
  const [pendingRequests, setPendingRequests] = useState<WalletConnectPendingRequestDto[]>([])
  const [identities, setIdentities] = useState<WalletConnectIdentityOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [nextStatus, nextSessions, nextRequests, rawIdentities, usernames] = await Promise.all([
        API.getWalletConnectStatus(walletId),
        API.getWalletConnectSessions(walletId),
        API.getPendingWalletConnectRequests(walletId),
        API.getIdentities(walletId).catch(() => []),
        API.getUsernames(walletId).catch(() => []),
      ])
      const usernameById = new Map<string, string>()
      for (const item of usernames) {
        if (!usernameById.has(item.identifier)) {
          usernameById.set(item.identifier, item.label)
        }
      }
      const identityList = Array.isArray(rawIdentities)
        ? (rawIdentities as Array<{ identifier: string }>)
        : []
      const identityOptions: WalletConnectIdentityOption[] = identityList.map(entry => ({
        identifier: entry.identifier,
        username: usernameById.get(entry.identifier) ?? null,
      }))
      setStatus(nextStatus)
      setSessions(nextSessions)
      setPendingRequests(nextRequests.length > 0 ? nextRequests : nextStatus.pendingRequests)
      setIdentities(identityOptions)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load WalletConnect state')
    } finally {
      setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    setLoading(true)
    void refresh()
    const id = window.setInterval(() => {
      void refresh()
    }, WALLETCONNECT_POLL_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [refresh])

  return {
    status,
    sessions,
    pendingRequests,
    identities,
    loading,
    error,
    refresh,
  }
}
