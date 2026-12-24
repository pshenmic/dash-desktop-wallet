import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { CoinJoinSettingsPatchDto, CoinJoinStatusDto } from '@renderer/api/types'
import { COINJOIN_POLL_INTERVAL_MS } from '@renderer/constants/coinjoin'
import { getErrorMessage } from '@renderer/utils/error'

export function useCoinJoin(walletId: string | null): {
  status: CoinJoinStatusDto | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  updateSettings: (patch: CoinJoinSettingsPatchDto) => Promise<void>
  startMixing: (password: string) => Promise<CoinJoinStatusDto>
  stopMixing: () => Promise<void>
} {
  const [status, setStatus] = useState<CoinJoinStatusDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!walletId) {
      setStatus(null)
      setLoading(false)
      return
    }
    try {
      const next = await API.getCoinJoinStatus(walletId)
      setStatus(next)
      setError(null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    setLoading(true)
    void refresh()
    if (!walletId) return
    const timer = window.setInterval(() => {
      void refresh()
    }, COINJOIN_POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [walletId, refresh])

  const updateSettings = useCallback(async (patch: CoinJoinSettingsPatchDto) => {
    if (!walletId) return
    await API.setCoinJoinSettings(walletId, patch)
    await refresh()
  }, [walletId, refresh])

  const startMixing = useCallback(async (password: string) => {
    if (!walletId) throw new Error('No wallet selected')
    const next = await API.startCoinJoinMixing(walletId, password)
    setStatus(next)
    return next
  }, [walletId])

  const stopMixing = useCallback(async () => {
    if (!walletId) return
    const next = await API.stopCoinJoinMixing(walletId)
    setStatus(next)
  }, [walletId])

  return { status, loading, error, refresh, updateSettings, startMixing, stopMixing }
}
