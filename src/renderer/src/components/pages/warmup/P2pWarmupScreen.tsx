import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API } from '@renderer/api'
import {
  Button,
  LockIcon,
  SettingsIcon,
  Text,
  WalletIcon,
} from '@renderer/components/dash-ui-kit-extended'
import { SunIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import { toast } from '@renderer/components/ui/Toast'
import { LOCK_FADE_MS } from '@renderer/constants'
import { WARMUP_COPY, WARMUP_EXIT_FADE_MS } from '@renderer/constants/warmup'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { setThemePreference, useResolvedTheme } from '@renderer/hooks/useThemeController'
import { refreshWallets, useWallets } from '@renderer/hooks/useWallets'
import type { P2pWarmupScreenProps } from '@renderer/types/warmup'
import { isWalletSyncEnabled, setWalletSyncEnabled } from '@renderer/utils/connectionSettings'
import { getErrorMessage } from '@renderer/utils/error'
import { walletDisplayNameById } from '@renderer/utils/walletName'
import { isWalletSyncInactive } from '@renderer/utils/walletSync'
import { clampMonotonicProgress, describeWarmupSync } from '@renderer/utils/warmup'
import WarmupAuroraBackground from './WarmupAuroraBackground'
import WarmupOrbitalLoader from './WarmupOrbitalLoader'

export default function P2pWarmupScreen({ gatePhase }: P2pWarmupScreenProps): React.JSX.Element {
  const navigate = useNavigate()
  const { status, isLockingOut, lock } = useAuth()
  const { setDesired } = useConnectionModeContext()
  const wallets = useWallets()
  const resolvedTheme = useResolvedTheme()

  const selectedWalletId = status?.selectedWalletId ?? null
  const walletSync = status?.walletSync

  const [resuming, setResuming] = useState(false)
  const [syncEnabled, setSyncEnabled] = useState(isWalletSyncEnabled)
  const [elapsedMs, setElapsedMs] = useState(0)

  const entryTimeRef = useRef<number>(Date.now())
  const maxProgressRef = useRef<{ walletId: string | null; value: number }>({
    walletId: selectedWalletId,
    value: 0,
  })

  useEffect(() => {
    refreshWallets()
  }, [])

  useEffect(() => {
    entryTimeRef.current = Date.now()
    setElapsedMs(0)
    setSyncEnabled(isWalletSyncEnabled())
  }, [selectedWalletId])

  useEffect(() => {
    if (!isWalletSyncInactive(walletSync?.phase)) return
    const timerId = setInterval(() => {
      setElapsedMs(Date.now() - entryTimeRef.current)
      setSyncEnabled(isWalletSyncEnabled())
    }, 500)
    return () => clearInterval(timerId)
  }, [walletSync?.phase])

  const descriptor = describeWarmupSync(walletSync, selectedWalletId, {
    syncEnabled,
    elapsedMs,
    forceComplete: gatePhase === 'completing' || gatePhase === 'exiting',
  })

  useEffect(() => {
    if (!descriptor.isPaused && resuming) {
      setResuming(false)
    }
  }, [descriptor.isPaused, resuming])

  const resetProgressAllowed = maxProgressRef.current.walletId !== selectedWalletId
  const targetProgress = clampMonotonicProgress(
    maxProgressRef.current.value,
    descriptor.progress,
    resetProgressAllowed,
  )
  maxProgressRef.current = {
    walletId: selectedWalletId,
    value: targetProgress,
  }

  const walletName = walletDisplayNameById(wallets, selectedWalletId) ?? 'Wallet'
  const activeWallet = wallets.find((wallet) => wallet.walletId === selectedWalletId)
  const network = status?.network ?? activeWallet?.network ?? null
  const networkLabel = network === 'testnet' ? 'Testnet' : network === 'mainnet' ? 'Mainnet' : null

  const handleResume = async (): Promise<void> => {
    if (!selectedWalletId || resuming) return
    setResuming(true)
    try {
      setWalletSyncEnabled(true)
      setSyncEnabled(true)
      entryTimeRef.current = Date.now()
      setElapsedMs(0)
      await API.startWalletSync(selectedWalletId)
    } catch (error) {
      setResuming(false)
      toast.error(`**Could not resume sync** ${getErrorMessage(error)}`)
    }
  }

  const isExiting = gatePhase === 'exiting' || isLockingOut
  const transitionDurationMs = isLockingOut ? LOCK_FADE_MS : WARMUP_EXIT_FADE_MS

  return (
    <div
      className={`fixed inset-x-0 bottom-0 top-[var(--titlebar-h)] z-50 flex flex-col justify-between overflow-hidden select-none overlay-fade-in transition-[opacity,transform] ease-out ${
        isExiting ? 'pointer-events-none scale-[1.015] opacity-0' : 'scale-100 opacity-100'
      }`}
      style={{ transitionDuration: `${transitionDurationMs}ms` }}
    >
      <WarmupAuroraBackground isComplete={descriptor.isComplete} />

      <header className="relative z-10 flex items-center justify-between px-12 pt-12">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-dash-primary-dark-blue/10 bg-white/65 px-4 py-2 backdrop-blur-md shadow-[0_8px_24px_rgba(12,28,51,0.06)] dark:border-white/14 dark:bg-white/8 dark:shadow-[0_8px_24px_rgba(0,0,0,0.24)]">
          <WalletIcon size={16} color="currentColor" className="shrink-0 text-dash-brand dark:text-dash-mint" />
          <Text size={14} weight="medium" color="brand" className="max-w-48 truncate">
            {walletName}
          </Text>
          {networkLabel && (
            <span className="rounded-full bg-dash-brand/10 px-2.5 py-0.5 text-[0.75rem] font-medium text-dash-brand dark:bg-dash-mint/15 dark:text-dash-mint">
              {networkLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setThemePreference(resolvedTheme === 'dark' ? 'light' : 'dark')}
            title={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex size-11 cursor-pointer items-center justify-center rounded-[0.9375rem] border border-dash-primary-dark-blue/10 bg-white/65 backdrop-blur-md transition-colors hover:bg-white/85 dark:border-white/14 dark:bg-white/8 dark:hover:bg-white/14"
          >
            <SunIcon size={22} className="dash-text-default" />
          </button>

          <button
            type="button"
            onClick={lock}
            title={WARMUP_COPY.lockLabel}
            aria-label={WARMUP_COPY.lockLabel}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-[0.9375rem] border border-dash-primary-dark-blue/10 bg-white/65 px-4 backdrop-blur-md transition-colors hover:bg-white/85 dark:border-white/14 dark:bg-white/8 dark:hover:bg-white/14"
          >
            <LockIcon size={12} color="currentColor" className="dash-text-default" />
            <Text size={14} weight="medium" color="brand">
              {WARMUP_COPY.lockLabel}
            </Text>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-12">
        <WarmupOrbitalLoader
          progress={targetProgress}
          indeterminate={descriptor.indeterminate}
          isComplete={descriptor.isComplete}
          isPaused={descriptor.isPaused}
          hasError={descriptor.errorText !== null}
        />

        <div className="flex flex-col items-center gap-1.5 text-center">
          <div key={descriptor.phaseKey} className="phase-fade-in">
            <Text as="h1" size={20} weight="bold" color="brand" className="tracking-tight">
              {descriptor.title}
            </Text>
          </div>

          {!descriptor.isComplete && !descriptor.isPaused && descriptor.etaText !== null ? (
            <Text as="p" size={14} weight="medium" color="brand" opacity={50} className="h-5 tabular-nums">
              {WARMUP_COPY.etaLabel} {descriptor.etaText}
            </Text>
          ) : (
            <div className="h-5" aria-hidden="true" />
          )}
        </div>

        {(descriptor.errorText || descriptor.isPaused) && (
          <div className="flex flex-col items-center gap-3">
            {descriptor.errorText && (
              <div
                role="alert"
                className="max-w-md rounded-[0.9375rem] border border-dash-red/25 bg-dash-red-5 px-4 py-2 text-center backdrop-blur-md"
              >
                <Text size={12} weight="medium" color="red">
                  {descriptor.errorText}
                </Text>
              </div>
            )}
            {descriptor.isPaused && (
              <Button
                type="button"
                colorScheme="primary"
                size="compact"
                disabled={resuming || selectedWalletId === null}
                onClick={() => void handleResume()}
                className="normal-case h-10 rounded-full px-6"
              >
                {resuming ? WARMUP_COPY.resumingCta : WARMUP_COPY.resumeCta}
              </Button>
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-3 px-12 pb-12">
        <Button
          type="button"
          variant="solid"
          colorScheme="primary-light"
          size="compact"
          onClick={() => setDesired('rpc')}
          className="normal-case h-10 rounded-full border border-dash-primary-dark-blue/10 px-5 backdrop-blur-md dark:border-white/14"
        >
          {WARMUP_COPY.switchToRpcCta}
        </Button>

        <Button
          type="button"
          variant="solid"
          colorScheme="primary-light"
          size="compact"
          onClick={() => navigate('/connection-settings')}
          className="normal-case h-10 gap-2 rounded-full border border-dash-primary-dark-blue/10 px-5 backdrop-blur-md dark:border-white/14"
        >
          <SettingsIcon size={15} color="currentColor" className="dash-text-default" />
          {WARMUP_COPY.connectionSettingsCta}
        </Button>
      </footer>
    </div>
  )
}
