import { ConnectionType, WalletSyncPhase, type WalletSyncStatus } from '@renderer/api/types'
import {
  WARMUP_AUTOSTART_GRACE_MS,
  WARMUP_COMPLETE_HOLD_MS,
  WARMUP_COPY,
  WARMUP_MIN_DISPLAY_MS,
  WARMUP_PROGRESS_BOUNDS,
} from '@renderer/constants/warmup'
import type { DescribeWarmupSyncOptions, WarmupSyncDescriptor } from '@renderer/types/warmup'
import { formatSyncEta, isWalletSyncInactive } from '@renderer/utils/walletSync'

function safeRatio(current: number, total: number): number {
  if (total <= 0) return 0
  return Math.max(0, Math.min(1, current / total))
}

function resolveEtaText(ms: number | null | undefined, isPaused: boolean): string | null {
  if (isPaused || ms == null || !Number.isFinite(ms) || ms <= 0) return null
  return formatSyncEta(ms)
}

export function shouldStartWarmupOnEntry(
  connectionType: ConnectionType,
  selectedWalletId: string | null,
  sync: WalletSyncStatus | undefined,
): boolean {
  return (
    connectionType === 'p2p'
    && selectedWalletId !== null
    && !(sync?.phase === WalletSyncPhase.Synced && sync?.walletId === selectedWalletId)
  )
}

export function isWarmupSyncCompleteForWallet(
  selectedWalletId: string | null,
  sync: WalletSyncStatus | undefined,
): boolean {
  return (
    selectedWalletId !== null
    && sync?.walletId === selectedWalletId
    && sync?.phase === WalletSyncPhase.Synced
  )
}

export function isWarmupSyncPaused(
  sync: WalletSyncStatus | undefined,
  syncEnabled: boolean,
  elapsedSinceEntryMs: number,
): boolean {
  if (!isWalletSyncInactive(sync?.phase)) return false
  if (!syncEnabled) return true
  return elapsedSinceEntryMs >= WARMUP_AUTOSTART_GRACE_MS
}

export function computeCompletionHoldMs(shownAt: number | null, now: number): number {
  if (shownAt === null) return 0
  return Math.max(WARMUP_COMPLETE_HOLD_MS, WARMUP_MIN_DISPLAY_MS - Math.max(0, now - shownAt))
}

export function clampMonotonicProgress(
  previous: number,
  next: number,
  resetAllowed: boolean,
): number {
  const clampedNext = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0
  if (resetAllowed) return clampedNext
  const clampedPrev = Number.isFinite(previous) ? Math.max(0, Math.min(1, previous)) : 0
  return Math.max(clampedPrev, clampedNext)
}

export function describeWarmupSync(
  sync: WalletSyncStatus | undefined,
  selectedWalletId: string | null,
  options: DescribeWarmupSyncOptions,
): WarmupSyncDescriptor {
  const { syncEnabled, elapsedMs, forceComplete = false } = options
  const walletMismatch = Boolean(sync?.walletId && selectedWalletId && sync.walletId !== selectedWalletId)
  const effectiveSync = walletMismatch ? undefined : sync
  const phase = effectiveSync?.phase
  const isComplete = forceComplete || phase === WalletSyncPhase.Synced

  if (isComplete) {
    return {
      phaseKey: 'complete',
      title: WARMUP_COPY.completeTitle,
      progress: WARMUP_PROGRESS_BOUNDS.complete,
      indeterminate: false,
      isComplete: true,
      isPaused: false,
      etaText: null,
      errorText: null,
    }
  }

  const isPaused = walletMismatch
    ? isWarmupSyncPaused(undefined, syncEnabled, elapsedMs)
    : isWarmupSyncPaused(effectiveSync, syncEnabled, elapsedMs)
  const errorText = effectiveSync?.lastError ?? null
  const etaText = resolveEtaText(effectiveSync?.phaseEtaMs, isPaused)
  const tipHeight = effectiveSync?.tipHeight ?? 0
  const estimatedChainHeight = effectiveSync?.estimatedChainHeight ?? 0
  const cfheadersHeight = effectiveSync?.cfheadersHeight ?? 0
  const cfilterScanHeight = effectiveSync?.cfilterScanHeight ?? 0

  switch (phase) {
    case WalletSyncPhase.Connecting:
      return {
        phaseKey: 'connecting',
        title: WARMUP_COPY.connectingTitle,
        progress: WARMUP_PROGRESS_BOUNDS.connecting,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingHeaders:
      return {
        phaseKey: 'headers',
        title: WARMUP_COPY.headersTitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.connecting
          + safeRatio(tipHeight, estimatedChainHeight)
            * (WARMUP_PROGRESS_BOUNDS.headersEnd - WARMUP_PROGRESS_BOUNDS.connecting),
        indeterminate: estimatedChainHeight <= 0,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncedHeaders:
      return {
        phaseKey: 'headers',
        title: WARMUP_COPY.headersTitle,
        progress: WARMUP_PROGRESS_BOUNDS.headersEnd,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfcheckpt:
      return {
        phaseKey: 'filters',
        title: WARMUP_COPY.filtersTitle,
        progress: WARMUP_PROGRESS_BOUNDS.filtersStart,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfheaders:
      return {
        phaseKey: 'filters',
        title: WARMUP_COPY.filtersTitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.filtersStart
          + safeRatio(cfheadersHeight, tipHeight)
            * (WARMUP_PROGRESS_BOUNDS.filtersEnd - WARMUP_PROGRESS_BOUNDS.filtersStart),
        indeterminate: tipHeight <= 0,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfilters:
      return {
        phaseKey: 'scan',
        title: WARMUP_COPY.scanTitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.filtersEnd
          + safeRatio(cfilterScanHeight, tipHeight)
            * (WARMUP_PROGRESS_BOUNDS.scanEnd - WARMUP_PROGRESS_BOUNDS.filtersEnd),
        indeterminate: tipHeight <= 0,
        isComplete: false,
        isPaused: false,
        etaText,
        errorText,
      }

    case WalletSyncPhase.Idle:
    case WalletSyncPhase.Stopped:
    case undefined:
      return {
        phaseKey: isPaused ? 'paused' : 'connecting',
        title: isPaused ? WARMUP_COPY.pausedTitle : WARMUP_COPY.connectingTitle,
        progress: WARMUP_PROGRESS_BOUNDS.initial,
        indeterminate: !isPaused,
        isComplete: false,
        isPaused,
        etaText,
        errorText,
      }
  }
}
