import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import { useNavigate } from 'react-router-dom'
import { AppStatus, SecuritySettings, WalletSyncStatus } from '@renderer/api/types'
import { APP_STATUS_POLL_MS, LOCK_FADE_MS } from '@renderer/constants'
import {
  SECURITY_ACTIVITY_EVENTS,
  SECURITY_AUTO_LOCK_CHECK_INTERVAL_MS,
  SECURITY_CLOCK_BACK_TOLERANCE_MS,
} from '@renderer/constants/security'
import { applyHideBalancesOnLaunch } from '@renderer/hooks/useBalanceVisibility'
import { toast } from '@renderer/components/ui/Toast'
import { getErrorMessage } from '@renderer/utils/error'

function isSameSync(a: WalletSyncStatus, b: WalletSyncStatus): boolean {
  return a.phase === b.phase
    && a.network === b.network
    && a.walletId === b.walletId
    && a.tipHeight === b.tipHeight
    && a.tipHash === b.tipHash
    && a.estimatedChainHeight === b.estimatedChainHeight
    && a.cfheadersHeight === b.cfheadersHeight
    && a.cfilterScanHeight === b.cfilterScanHeight
    && a.matchedBlocksPending === b.matchedBlocksPending
    && a.peerCount === b.peerCount
    && a.filterCapablePeerCount === b.filterCapablePeerCount
    && a.lockPeerCount === b.lockPeerCount
    && a.peerMode === b.peerMode
    && a.phaseEtaMs === b.phaseEtaMs
    && a.lastError === b.lastError
}

function isSameStatus(a: AppStatus | null, b: AppStatus): boolean {
  if (a === null) return false
  return a.ready === b.ready
    && a.selectedWalletId === b.selectedWalletId
    && a.network === b.network
    && a.connectionStatus === b.connectionStatus
    && a.walletDataRevision === b.walletDataRevision
    && isSameSync(a.walletSync, b.walletSync)
}

interface AuthContextValue {
  bootstrapped: boolean
  status: AppStatus | null
  securitySettings: SecuritySettings | null
  isAuthenticated: boolean
  isLockingOut: boolean
  preselectedWalletId: string | null
  refreshStatus: () => Promise<void>
  refreshSecuritySettings: (walletId?: string | null) => Promise<SecuritySettings | null>
  loginSuccess: () => Promise<void>
  setPreselectedWalletId: (walletId: string | null) => void
  switchWallet: (walletId: string) => Promise<void>
  goToCreateWallet: () => void
  lock: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [bootstrapped, setBootstrapped] = useState(false)
  const [status, setStatus] = useState<AppStatus | null>(null)
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings | null>(null)
  const [unlocked, setUnlocked] = useState(false)
  const [lockingOut, setLockingOut] = useState(false)
  const [preselectedWalletId, setPreselectedWalletId] = useState<string | null>(null)
  const lastActivityRef = useRef<number>(Date.now())
  const lockingOutRef = useRef(false)
  const navigate = useNavigate()

  const refreshStatus = useCallback(async () => {
    const next = await API.getStatus() as AppStatus
    setStatus(prev => isSameStatus(prev, next) ? prev : next)
  }, [])

  const refreshSecuritySettings = useCallback(async (walletId?: string | null): Promise<SecuritySettings | null> => {
    try {
      const targetWalletId = walletId !== undefined ? walletId : status?.selectedWalletId ?? null
      const next = await API.getSecuritySettings(targetWalletId)
      setSecuritySettings(next)
      applyHideBalancesOnLaunch(next.hideBalancesOnLaunch)
      return next
    } catch {
      return null
    }
  }, [status?.selectedWalletId])

  useEffect(() => {
    refreshStatus()
      .catch(() => setStatus(null))
      .finally(() => setBootstrapped(true))
    void refreshSecuritySettings(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshStatus])

  useEffect(() => {
    const id = setInterval(() => {
      refreshStatus().catch(() => {})
    }, APP_STATUS_POLL_MS)
    return () => clearInterval(id)
  }, [refreshStatus])

  const loginSuccess = useCallback(async () => {
    await refreshStatus()
    lastActivityRef.current = Date.now()
    setUnlocked(true)
    setPreselectedWalletId(null)
    void refreshSecuritySettings()
  }, [refreshStatus, refreshSecuritySettings])

  const switchWallet = useCallback(async (walletId: string) => {
    if (!walletId) return
    setPreselectedWalletId(walletId)
    try {
      await API.selectWallet(walletId)
    } catch (error) {
      toast.error(`**Could not switch wallet** Try again. ${getErrorMessage(error)}`)
      return
    }
    lastActivityRef.current = Date.now()
    setUnlocked(true)
    await refreshStatus()
    void refreshSecuritySettings(walletId)
    navigate('/')
  }, [navigate, refreshStatus, refreshSecuritySettings])

  const goToCreateWallet = useCallback(() => {
    setPreselectedWalletId(null)
    navigate('/create-wallet')
  }, [navigate])

  const lock = useCallback(() => {
    if (lockingOutRef.current) return
    lockingOutRef.current = true
    setLockingOut(true)
    void API.clearUnlockSession(status?.selectedWalletId ?? null).catch(() => {})
    setTimeout(() => {
      setUnlocked(false)
      setLockingOut(false)
      lockingOutRef.current = false
      void refreshSecuritySettings(status?.selectedWalletId ?? null)
      navigate('/')
    }, LOCK_FADE_MS)
  }, [navigate, status?.selectedWalletId, refreshSecuritySettings])

  const isAuthenticated = Boolean(status?.ready && status?.selectedWalletId && unlocked)

  useEffect(() => {
    if (!isAuthenticated) return
    void refreshSecuritySettings(status?.selectedWalletId ?? null)
  }, [isAuthenticated, status?.selectedWalletId, refreshSecuritySettings])

  // Wipe session and lock immediately on OS sleep / lock-screen events from main process.
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onSystemLock?.(() => {
      if (isAuthenticated) {
        lock()
      }
    })
    return () => {
      unsubscribe?.()
    }
  }, [isAuthenticated, lock])

  // Idle auto-lock based on user activity without resetting timers on every pointer move.
  useEffect(() => {
    const autoLockMinutes = securitySettings?.autoLockMinutes ?? 0
    if (!isAuthenticated || autoLockMinutes <= 0) return

    lastActivityRef.current = Date.now()
    const recordActivity = (): void => {
      lastActivityRef.current = Date.now()
    }

    for (const eventName of SECURITY_ACTIVITY_EVENTS) {
      window.addEventListener(eventName, recordActivity, { passive: true })
    }

    const intervalId = window.setInterval(() => {
      const now = Date.now()
      const last = lastActivityRef.current
      const clockJumpedBack = now < last - SECURITY_CLOCK_BACK_TOLERANCE_MS
      const idleMs = now - last
      if (clockJumpedBack || idleMs >= autoLockMinutes * 60_000) {
        lock()
      }
    }, SECURITY_AUTO_LOCK_CHECK_INTERVAL_MS)

    return () => {
      for (const eventName of SECURITY_ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, recordActivity)
      }
      window.clearInterval(intervalId)
    }
  }, [isAuthenticated, securitySettings?.autoLockMinutes, lock])

  const value = useMemo<AuthContextValue>(() => ({
    bootstrapped,
    status,
    securitySettings,
    isAuthenticated,
    isLockingOut: lockingOut,
    preselectedWalletId,
    refreshStatus,
    refreshSecuritySettings,
    loginSuccess,
    setPreselectedWalletId,
    switchWallet,
    goToCreateWallet,
    lock
  }), [bootstrapped, status, securitySettings, isAuthenticated, unlocked, lockingOut, preselectedWalletId, refreshStatus, refreshSecuritySettings, loginSuccess, switchWallet, goToCreateWallet, lock])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
