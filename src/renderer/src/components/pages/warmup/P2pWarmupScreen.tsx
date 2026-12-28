import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DashLogo } from 'dash-ui-kit/react'
import { API } from '@renderer/api'
import {
  Button,
  CheckIcon,
  LockIcon,
  SettingsIcon,
  Text,
  WalletIcon,
} from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, SunIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import { toast } from '@renderer/components/ui/Toast'
import { LOCK_FADE_MS } from '@renderer/constants'
import { ICON_CHIP } from '@renderer/constants/surfaces'
import { WARMUP_CLASSES, WARMUP_COPY, WARMUP_EXIT_FADE_MS } from '@renderer/constants/warmup'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { useSmoothProgress } from '@renderer/hooks/useSmoothProgress'
import { setThemePreference, useResolvedTheme } from '@renderer/hooks/useThemeController'
import { refreshWallets, useWallets } from '@renderer/hooks/useWallets'
import type { P2pWarmupScreenProps } from '@renderer/types/warmup'
import { isWalletSyncEnabled, setWalletSyncEnabled } from '@renderer/utils/connectionSettings'
import { getErrorMessage } from '@renderer/utils/error'
import { walletDisplayNameById } from '@renderer/utils/walletName'
import { isWalletSyncInactive } from '@renderer/utils/walletSync'
import {
  clampMonotonicProgress,
  describeWarmupSync,
  resolveWarmupContinueLabel,
} from '@renderer/utils/warmup'
import WarmupStepList from './WarmupStepList'

export default function P2pWarmupScreen({
  gatePhase,
  onDismiss,
}: P2pWarmupScreenProps): React.JSX.Element {
  const navigate = useNavigate()
  const { status, isLockingOut, lock } = useAuth()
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

  const visualProgress = useSmoothProgress(descriptor.isComplete ? 1 : targetProgress)
  const clampedVisualProgress = Math.max(0, Math.min(1, visualProgress))
  const percent = Math.round(clampedVisualProgress * 100)

  const walletName = walletDisplayNameById(wallets, selectedWalletId) ?? WARMUP_COPY.walletFallbackName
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
      toast.error(`${WARMUP_COPY.resumeErrorPrefix} ${getErrorMessage(error)}`)
    }
  }

  const isExiting = gatePhase === 'exiting' || isLockingOut
  const transitionDurationMs = isLockingOut ? LOCK_FADE_MS : WARMUP_EXIT_FADE_MS
  const hasError = descriptor.errorText !== null
  const continueLabel = resolveWarmupContinueLabel(descriptor)

  const ambientGlowTone = descriptor.isComplete
    ? WARMUP_CLASSES.ambientGlowComplete
    : descriptor.isPaused
      ? WARMUP_CLASSES.ambientGlowPaused
      : WARMUP_CLASSES.ambientGlowActive

  const progressFillTone = hasError
    ? 'bg-dash-red'
    : descriptor.isPaused
      ? 'bg-dash-orange'
      : 'bg-dash-brand dark:bg-dash-mint'

  const statusDotTone = hasError
    ? 'bg-dash-red'
    : descriptor.isPaused
      ? 'bg-dash-orange'
      : descriptor.isComplete
        ? 'bg-dash-green dark:bg-dash-mint'
        : 'bg-dash-brand dark:bg-dash-mint animate-pulse'

  const rightMetaText = descriptor.etaText !== null
    ? `${WARMUP_COPY.etaPrefix}: ${descriptor.etaText}`
    : descriptor.counterText

  const showShimmer = descriptor.indeterminate && !descriptor.isPaused && !descriptor.isComplete

  return (
    <div
      className={`${WARMUP_CLASSES.overlay} ${
        isExiting ? 'pointer-events-none scale-[1.015] opacity-0' : 'scale-100 opacity-100'
      }`}
      style={{ transitionDuration: `${transitionDurationMs}ms` }}
    >
      <div className={`${WARMUP_CLASSES.ambientGlowBase} ${ambientGlowTone}`} aria-hidden="true" />

      <header className={WARMUP_CLASSES.header}>
        <div className={WARMUP_CLASSES.headerWalletChip}>
          <span className={ICON_CHIP} aria-hidden="true">
            <WalletIcon size={14} color="currentColor" />
          </span>
          <Text size={14} weight="medium" color="brand" className="max-w-56 truncate">
            {walletName}
          </Text>
          {networkLabel && (
            <span className={WARMUP_CLASSES.networkBadge}>{networkLabel}</span>
          )}
        </div>

        <div className="flex items-center gap-[.625rem]">
          <button
            type="button"
            onClick={() => setThemePreference(resolvedTheme === 'dark' ? 'light' : 'dark')}
            title={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className={WARMUP_CLASSES.headerIconButton}
          >
            <SunIcon size={24} className="dash-text-default" />
          </button>

          <button
            type="button"
            onClick={lock}
            title={WARMUP_COPY.lockLabel}
            aria-label={WARMUP_COPY.lockLabel}
            className={WARMUP_CLASSES.headerTextButton}
          >
            <LockIcon size={12} color="currentColor" className="dash-text-default" />
            <Text size={14} weight="medium" color="brand">
              {WARMUP_COPY.lockLabel}
            </Text>
          </button>
        </div>
      </header>

      <main className={WARMUP_CLASSES.main}>
        <section className={WARMUP_CLASSES.card}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {descriptor.isComplete ? (
                <div className={WARMUP_CLASSES.completeTile} aria-hidden="true">
                  <CheckIcon size={24} color="currentColor" className="[&_circle]:hidden" />
                </div>
              ) : (
                <div className={WARMUP_CLASSES.logoTile} aria-hidden="true">
                  <DashLogo containerSize={26} />
                </div>
              )}

              <div className="flex min-w-0 flex-col gap-0.5">
                <Text
                  size={10}
                  weight="extrabold"
                  color="blue-mint"
                  transform="uppercase"
                  className="tracking-[0.1em]"
                >
                  {descriptor.eyebrow}
                </Text>
                <div key={descriptor.phaseKey} className="phase-fade-in">
                  <Text
                    as="h1"
                    size={20}
                    weight="extrabold"
                    color="brand"
                    className="leading-tight tracking-tight"
                  >
                    {descriptor.title}
                  </Text>
                </div>
              </div>
            </div>

            <Text
              size={24}
              weight="extrabold"
              color="blue-mint"
              className="shrink-0 tabular-nums leading-none tracking-tight"
            >
              {percent}%
            </Text>
          </div>

          <div className="flex flex-col gap-2.5">
            <Text as="p" size={12} weight="medium" color="brand" opacity={60} className="leading-relaxed">
              {descriptor.subtitle}
            </Text>

            <div
              className={WARMUP_CLASSES.progressTrack}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label={WARMUP_COPY.progressAriaLabel}
            >
              <div
                className={`${WARMUP_CLASSES.progressFill} ${progressFillTone}`}
                style={{ width: `${clampedVisualProgress * 100}%` }}
              />
              {showShimmer && <div className={WARMUP_CLASSES.progressShimmer} aria-hidden="true" />}
            </div>

            <div className="flex min-h-4 items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={`size-2 shrink-0 rounded-full ${statusDotTone}`} aria-hidden="true" />
                <Text size={12} weight="medium" color="brand" opacity={60} className="tabular-nums">
                  {descriptor.peerCountText}
                </Text>
              </div>
              {rightMetaText !== null && (
                <Text size={12} weight="medium" color="brand" opacity={60} className="tabular-nums">
                  {rightMetaText}
                </Text>
              )}
            </div>
          </div>

          <WarmupStepList steps={descriptor.steps} />

          {descriptor.errorText !== null && (
            <Alert
              tone={AlertTone.Warning}
              icon={<ExclamationIcon size={16} color="currentColor" />}
              title={WARMUP_COPY.errorAlertTitle}
              description={descriptor.errorText}
            />
          )}

          {descriptor.isPaused ? (
            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                colorScheme="primary"
                size="compact"
                disabled={resuming || selectedWalletId === null}
                onClick={() => void handleResume()}
                className={`${WARMUP_CLASSES.actionButton} w-full`}
              >
                {resuming ? WARMUP_COPY.resumingCta : WARMUP_COPY.resumeCta}
              </Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  colorScheme="lightBlue-mint"
                  size="compact"
                  onClick={onDismiss}
                  className={WARMUP_CLASSES.actionButton}
                >
                  {continueLabel}
                </Button>
                <Button
                  type="button"
                  colorScheme="primary-light"
                  size="compact"
                  onClick={() => navigate('/connection-settings')}
                  className={`${WARMUP_CLASSES.actionButton} gap-2`}
                >
                  <SettingsIcon size={15} color="currentColor" className="dash-text-default" />
                  {WARMUP_COPY.connectionSettingsCta}
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                colorScheme="lightBlue-mint"
                size="compact"
                disabled={descriptor.isComplete}
                onClick={onDismiss}
                className={WARMUP_CLASSES.actionButton}
              >
                {continueLabel}
              </Button>
              <Button
                type="button"
                colorScheme="primary-light"
                size="compact"
                disabled={descriptor.isComplete}
                onClick={() => navigate('/connection-settings')}
                className={`${WARMUP_CLASSES.actionButton} gap-2`}
              >
                <SettingsIcon size={15} color="currentColor" className="dash-text-default" />
                {WARMUP_COPY.connectionSettingsCta}
              </Button>
            </div>
          )}
        </section>
      </main>

      <div className="h-12" aria-hidden="true" />
    </div>
  )
}
