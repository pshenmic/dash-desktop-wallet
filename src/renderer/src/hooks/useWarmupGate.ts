import { useCallback, useEffect, useRef, useState } from 'react'
import {
  WARMUP_BYPASSED_PATHS,
  WARMUP_EXIT_FADE_MS,
} from '@renderer/constants/warmup'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import type {
  UseWarmupGateResult,
  WarmupGatePhase,
  WarmupSessionRecord,
} from '@renderer/types/warmup'
import {
  computeCompletionHoldMs,
  isWarmupSyncCompleteForWallet,
  resolveWarmupDismissPhase,
  shouldStartWarmupOnEntry,
} from '@renderer/utils/warmup'

export function useWarmupGate(pathname: string): UseWarmupGateResult {
  const { isAuthenticated, status } = useAuth()
  const { desired, ready } = useConnectionModeContext()
  const selectedWalletId = status?.selectedWalletId ?? null
  const walletSync = status?.walletSync
  const isBypassedRoute = (WARMUP_BYPASSED_PATHS as readonly string[]).includes(pathname)
  const isConnectionSettingsRoute = pathname === '/connection-settings'

  const sessionRef = useRef<WarmupSessionRecord | null>(null)
  const shownAtRef = useRef<number | null>(null)
  const holdMsRef = useRef<number>(0)
  const [phase, setPhase] = useState<WarmupGatePhase>('inactive')

  useEffect(() => {
    if (!isAuthenticated || selectedWalletId === null || !ready) {
      sessionRef.current = null
      shownAtRef.current = null
      setPhase('inactive')
      return
    }

    if (sessionRef.current?.walletId !== selectedWalletId) {
      shownAtRef.current = null
      const shouldGate = shouldStartWarmupOnEntry(desired, selectedWalletId, walletSync)
      sessionRef.current = {
        walletId: selectedWalletId,
        mode: shouldGate ? 'gated' : 'bypassed',
      }
      setPhase(shouldGate ? 'active' : 'inactive')
      return
    }

    if (sessionRef.current.mode !== 'gated') return

    if (phase === 'active') {
      if (!isBypassedRoute && shownAtRef.current === null) {
        shownAtRef.current = Date.now()
      }

      if (desired !== 'p2p') {
        setPhase(isConnectionSettingsRoute ? 'inactive' : 'exiting')
        return
      }

      if (isWarmupSyncCompleteForWallet(selectedWalletId, walletSync)) {
        if (isConnectionSettingsRoute) {
          setPhase('inactive')
        } else {
          holdMsRef.current = computeCompletionHoldMs(shownAtRef.current, Date.now())
          setPhase('completing')
        }
      }
    }
  }, [
    desired,
    isAuthenticated,
    isBypassedRoute,
    isConnectionSettingsRoute,
    phase,
    ready,
    selectedWalletId,
    walletSync,
  ])

  useEffect(() => {
    if (phase !== 'completing') return
    const timerId = setTimeout(() => {
      setPhase('exiting')
    }, holdMsRef.current)
    return () => clearTimeout(timerId)
  }, [phase])

  useEffect(() => {
    if (phase !== 'exiting') return
    const timerId = setTimeout(() => {
      setPhase('inactive')
    }, WARMUP_EXIT_FADE_MS)
    return () => clearTimeout(timerId)
  }, [phase])

  const dismiss = useCallback((): void => {
    if (selectedWalletId !== null) {
      sessionRef.current = { walletId: selectedWalletId, mode: 'bypassed' }
    }
    shownAtRef.current = null
    setPhase((current) => resolveWarmupDismissPhase(current, isConnectionSettingsRoute))
  }, [isConnectionSettingsRoute, selectedWalletId])

  let effectivePhase: WarmupGatePhase = phase
  if (!isAuthenticated || selectedWalletId === null || !ready) {
    effectivePhase = 'inactive'
  } else if (sessionRef.current?.walletId !== selectedWalletId) {
    effectivePhase = shouldStartWarmupOnEntry(desired, selectedWalletId, walletSync)
      ? 'active'
      : 'inactive'
  }

  return {
    phase: effectivePhase,
    isBlockingShell: effectivePhase === 'active',
    showOverlay:
      effectivePhase === 'active'
        ? !isConnectionSettingsRoute
        : effectivePhase === 'completing' || effectivePhase === 'exiting',
    shouldMountShellUnderneath: effectivePhase !== 'active',
    dismiss,
  }
}
