import { ConnectionType, WalletSyncPhase, type WalletSyncStatus } from '@renderer/api/types'
import {
  WARMUP_AUTOSTART_GRACE_MS,
  WARMUP_COMPLETE_HOLD_MS,
  WARMUP_COPY,
  WARMUP_MIN_DISPLAY_MS,
  WARMUP_PROGRESS_BOUNDS,
  WARMUP_STEP_ORDER,
} from '@renderer/constants/warmup'
import type {
  DescribeWarmupSyncOptions,
  WarmupGatePhase,
  WarmupStepId,
  WarmupStepItem,
  WarmupStepState,
  WarmupSyncDescriptor,
} from '@renderer/types/warmup'
import { formatSyncEta, isWalletSyncInactive } from '@renderer/utils/walletSync'

function safeRatio(current: number, total: number): number {
  if (total <= 0) return 0
  return Math.max(0, Math.min(1, current / total))
}

function resolveEtaText(ms: number | null | undefined, isPaused: boolean): string | null {
  if (isPaused || ms == null || !Number.isFinite(ms) || ms <= 0) return null
  return formatSyncEta(ms)
}

function normalizePeerCount(peerCount: number | undefined): number {
  if (peerCount == null || !Number.isFinite(peerCount) || peerCount <= 0) return 0
  return Math.floor(peerCount)
}

function resolveActiveStepIndex(phase: WalletSyncPhase | undefined): number {
  switch (phase) {
    case WalletSyncPhase.SyncingHeaders:
      return 1
    case WalletSyncPhase.SyncedHeaders:
    case WalletSyncPhase.SyncingCfcheckpt:
    case WalletSyncPhase.SyncingCfheaders:
      return 2
    case WalletSyncPhase.SyncingCfilters:
      return 3
    case WalletSyncPhase.Connecting:
    case WalletSyncPhase.Idle:
    case WalletSyncPhase.Stopped:
    case undefined:
    default:
      return 0
  }
}

function resolveStepDetail(
  id: WarmupStepId,
  state: WarmupStepState,
  phase: WalletSyncPhase | undefined,
  sync: WalletSyncStatus | undefined,
): string | null {
  const peerCount = normalizePeerCount(sync?.peerCount)
  const tipHeight = sync?.tipHeight ?? 0
  const estimatedChainHeight = sync?.estimatedChainHeight ?? 0
  const cfheadersHeight = sync?.cfheadersHeight ?? 0
  const cfilterScanHeight = sync?.cfilterScanHeight ?? 0

  switch (id) {
    case 'connecting':
      return peerCount > 0 ? formatWarmupPeerCount(peerCount) : null
    case 'headers':
      if (state === 'done') {
        return tipHeight > 0 ? `${tipHeight.toLocaleString('en-US')} ${WARMUP_COPY.blocksUnit}` : null
      }
      if (phase === WalletSyncPhase.SyncingHeaders) {
        return formatWarmupCounter(tipHeight, estimatedChainHeight, WARMUP_COPY.blocksUnit)
      }
      return null
    case 'filters':
      if (state === 'done') {
        return tipHeight > 0 ? `${tipHeight.toLocaleString('en-US')} ${WARMUP_COPY.filtersUnit}` : null
      }
      if (phase === WalletSyncPhase.SyncingCfcheckpt) {
        return WARMUP_COPY.checkpointsDetail
      }
      if (phase === WalletSyncPhase.SyncingCfheaders) {
        return formatWarmupCounter(cfheadersHeight, tipHeight, WARMUP_COPY.filtersUnit)
      }
      return null
    case 'scan':
      if (state === 'done') {
        return tipHeight > 0 ? `${tipHeight.toLocaleString('en-US')} ${WARMUP_COPY.blocksUnit}` : null
      }
      if (phase === WalletSyncPhase.SyncingCfilters) {
        return formatWarmupCounter(cfilterScanHeight, tipHeight, WARMUP_COPY.blocksUnit)
      }
      return null
  }
}

export function formatWarmupPeerCount(peerCount: number | undefined): string {
  const count = normalizePeerCount(peerCount)
  const unit = count === 1 ? WARMUP_COPY.peerSingular : WARMUP_COPY.peerPlural
  return `${count} ${unit}`
}

export function formatWarmupCounter(current: number, total: number, unit?: string): string | null {
  if (!Number.isFinite(total) || total <= 0) return null
  const safeCurrent = Number.isFinite(current) ? Math.max(0, current) : 0
  const formatted = `${Math.round(safeCurrent).toLocaleString('en-US')} / ${Math.round(total).toLocaleString('en-US')}`
  return unit ? `${formatted} ${unit}` : formatted
}

export function buildWarmupSteps(
  phase: WalletSyncPhase | undefined,
  isComplete: boolean,
  isPaused: boolean,
  sync: WalletSyncStatus | undefined,
): readonly WarmupStepItem[] {
  if (isComplete) {
    return WARMUP_STEP_ORDER.map((id) => ({
      id,
      label: WARMUP_COPY.steps[id],
      state: 'done' as const,
      detail: resolveStepDetail(id, 'done', phase, sync),
    }))
  }

  const activeIndex = resolveActiveStepIndex(phase)
  return WARMUP_STEP_ORDER.map((id, index) => {
    let state: WarmupStepState
    if (index < activeIndex) {
      state = 'done'
    } else if (index === activeIndex) {
      state = isPaused ? 'paused' : 'active'
    } else {
      state = 'pending'
    }
    return {
      id,
      label: WARMUP_COPY.steps[id],
      state,
      detail: resolveStepDetail(id, state, phase, sync),
    }
  })
}

export function resolveWarmupContinueLabel(
  descriptor: Pick<WarmupSyncDescriptor, 'isPaused' | 'errorText'>,
): string {
  return descriptor.isPaused || descriptor.errorText !== null
    ? WARMUP_COPY.continueAnywayCta
    : WARMUP_COPY.continueInBackgroundCta
}

export function resolveWarmupDismissPhase(
  currentPhase: WarmupGatePhase,
  isConnectionSettingsRoute: boolean,
): WarmupGatePhase {
  if (currentPhase === 'inactive' || isConnectionSettingsRoute) return 'inactive'
  return 'exiting'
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
  const peerCount = normalizePeerCount(effectiveSync?.peerCount)
  const peerCountText = formatWarmupPeerCount(peerCount)

  if (isComplete) {
    return {
      phaseKey: 'complete',
      eyebrow: WARMUP_COPY.completeEyebrow,
      title: WARMUP_COPY.completeTitle,
      subtitle: WARMUP_COPY.completeSubtitle,
      progress: WARMUP_PROGRESS_BOUNDS.complete,
      indeterminate: false,
      isComplete: true,
      isPaused: false,
      steps: buildWarmupSteps(phase, true, false, effectiveSync),
      counterText: null,
      peerCount,
      peerCountText,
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
  const steps = buildWarmupSteps(phase, false, isPaused, effectiveSync)
  const eyebrow = isPaused ? WARMUP_COPY.pausedEyebrow : WARMUP_COPY.activeEyebrow

  switch (phase) {
    case WalletSyncPhase.Connecting:
      return {
        phaseKey: 'connecting',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.connectingTitle,
        subtitle: WARMUP_COPY.connectingSubtitle,
        progress: WARMUP_PROGRESS_BOUNDS.connecting,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: null,
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingHeaders:
      return {
        phaseKey: 'headers',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.headersTitle,
        subtitle: WARMUP_COPY.headersSubtitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.connecting
          + safeRatio(tipHeight, estimatedChainHeight)
            * (WARMUP_PROGRESS_BOUNDS.headersEnd - WARMUP_PROGRESS_BOUNDS.connecting),
        indeterminate: estimatedChainHeight <= 0,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: formatWarmupCounter(tipHeight, estimatedChainHeight, WARMUP_COPY.blocksUnit),
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncedHeaders:
      return {
        phaseKey: 'headers',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.headersTitle,
        subtitle: WARMUP_COPY.headersSubtitle,
        progress: WARMUP_PROGRESS_BOUNDS.headersEnd,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: null,
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfcheckpt:
      return {
        phaseKey: 'filters',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.filtersTitle,
        subtitle: WARMUP_COPY.filtersSubtitle,
        progress: WARMUP_PROGRESS_BOUNDS.filtersStart,
        indeterminate: true,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: WARMUP_COPY.checkpointsDetail,
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfheaders:
      return {
        phaseKey: 'filters',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.filtersTitle,
        subtitle: WARMUP_COPY.filtersSubtitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.filtersStart
          + safeRatio(cfheadersHeight, tipHeight)
            * (WARMUP_PROGRESS_BOUNDS.filtersEnd - WARMUP_PROGRESS_BOUNDS.filtersStart),
        indeterminate: tipHeight <= 0,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: formatWarmupCounter(cfheadersHeight, tipHeight, WARMUP_COPY.filtersUnit),
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.SyncingCfilters:
      return {
        phaseKey: 'scan',
        eyebrow: WARMUP_COPY.activeEyebrow,
        title: WARMUP_COPY.scanTitle,
        subtitle: WARMUP_COPY.scanSubtitle,
        progress:
          WARMUP_PROGRESS_BOUNDS.filtersEnd
          + safeRatio(cfilterScanHeight, tipHeight)
            * (WARMUP_PROGRESS_BOUNDS.scanEnd - WARMUP_PROGRESS_BOUNDS.filtersEnd),
        indeterminate: tipHeight <= 0,
        isComplete: false,
        isPaused: false,
        steps,
        counterText: formatWarmupCounter(cfilterScanHeight, tipHeight, WARMUP_COPY.blocksUnit),
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }

    case WalletSyncPhase.Idle:
    case WalletSyncPhase.Stopped:
    case undefined:
      return {
        phaseKey: isPaused ? 'paused' : 'connecting',
        eyebrow,
        title: isPaused ? WARMUP_COPY.pausedTitle : WARMUP_COPY.connectingTitle,
        subtitle: isPaused ? WARMUP_COPY.pausedSubtitle : WARMUP_COPY.connectingSubtitle,
        progress: WARMUP_PROGRESS_BOUNDS.initial,
        indeterminate: !isPaused,
        isComplete: false,
        isPaused,
        steps,
        counterText: null,
        peerCount,
        peerCountText,
        etaText,
        errorText,
      }
  }
}
