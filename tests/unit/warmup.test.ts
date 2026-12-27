import { describe, expect, it } from 'vitest'
import { WalletSyncPhase, type WalletSyncStatus } from '../../src/renderer/src/api/types'
import {
  WARMUP_AUTOSTART_GRACE_MS,
  WARMUP_COMPLETE_HOLD_MS,
  WARMUP_COPY,
  WARMUP_MIN_DISPLAY_MS,
} from '../../src/renderer/src/constants/warmup'
import {
  buildWarmupSteps,
  clampMonotonicProgress,
  computeCompletionHoldMs,
  describeWarmupSync,
  formatWarmupCounter,
  formatWarmupPeerCount,
  isWarmupSyncCompleteForWallet,
  isWarmupSyncPaused,
  resolveWarmupContinueLabel,
  resolveWarmupDismissPhase,
  shouldStartWarmupOnEntry,
} from '../../src/renderer/src/utils/warmup'

function makeSync(overrides: Partial<WalletSyncStatus> = {}): WalletSyncStatus {
  return {
    phase: WalletSyncPhase.Connecting,
    network: 'mainnet',
    walletId: 'wallet-1',
    tipHeight: 1000,
    tipHash: null,
    estimatedChainHeight: 2000,
    cfheadersHeight: 0,
    cfilterScanHeight: 0,
    matchedBlocksPending: 0,
    peerCount: 4,
    filterCapablePeerCount: 4,
    lockPeerCount: 4,
    peerMode: 'dynamic',
    phaseEtaMs: 12_000,
    lastError: null,
    updatedAt: 0,
    ...overrides,
  }
}

describe('WARMUP_COPY', () => {
  it('contains no RPC-related copy', () => {
    const allStrings: string[] = []
    const collect = (value: unknown): void => {
      if (typeof value === 'string') {
        allStrings.push(value)
      } else if (value && typeof value === 'object') {
        Object.values(value).forEach(collect)
      }
    }
    collect(WARMUP_COPY)
    for (const text of allStrings) {
      expect(text).not.toMatch(/\brpc\b/i)
      expect(text).not.toMatch(/dashscan/i)
    }
  })
})

describe('formatWarmupPeerCount', () => {
  it('handles undefined, zero, negative, non-finite, singular, and plural values', () => {
    expect(formatWarmupPeerCount(undefined)).toBe('0 peers')
    expect(formatWarmupPeerCount(0)).toBe('0 peers')
    expect(formatWarmupPeerCount(-3)).toBe('0 peers')
    expect(formatWarmupPeerCount(Number.NaN)).toBe('0 peers')
    expect(formatWarmupPeerCount(1)).toBe('1 peer')
    expect(formatWarmupPeerCount(1.8)).toBe('1 peer')
    expect(formatWarmupPeerCount(4)).toBe('4 peers')
  })
})

describe('formatWarmupCounter', () => {
  it('returns null when total is non-positive or non-finite', () => {
    expect(formatWarmupCounter(10, 0)).toBeNull()
    expect(formatWarmupCounter(10, -5, 'blocks')).toBeNull()
    expect(formatWarmupCounter(10, Number.NaN, 'blocks')).toBeNull()
  })

  it('formats current and total with optional unit and safe clamping', () => {
    expect(formatWarmupCounter(1234, 5678)).toBe('1,234 / 5,678')
    expect(formatWarmupCounter(1234, 5678, 'blocks')).toBe('1,234 / 5,678 blocks')
    expect(formatWarmupCounter(-5, 100, 'filters')).toBe('0 / 100 filters')
    expect(formatWarmupCounter(Number.NaN, 100, 'filters')).toBe('0 / 100 filters')
  })
})

describe('buildWarmupSteps', () => {
  it('marks connecting step active during initial/connecting phases and paused when paused', () => {
    const active = buildWarmupSteps(
      WalletSyncPhase.Connecting,
      false,
      false,
      makeSync({ phase: WalletSyncPhase.Connecting, peerCount: 2 }),
    )
    expect(active.map((s) => s.state)).toEqual(['active', 'pending', 'pending', 'pending'])
    expect(active[0].detail).toBe('2 peers')
    expect(active[1].detail).toBeNull()

    const paused = buildWarmupSteps(
      WalletSyncPhase.Stopped,
      false,
      true,
      makeSync({ phase: WalletSyncPhase.Stopped, peerCount: 0 }),
    )
    expect(paused.map((s) => s.state)).toEqual(['paused', 'pending', 'pending', 'pending'])
    expect(paused[0].detail).toBeNull()
  })

  it('tracks headers sync progress', () => {
    const steps = buildWarmupSteps(
      WalletSyncPhase.SyncingHeaders,
      false,
      false,
      makeSync({
        phase: WalletSyncPhase.SyncingHeaders,
        tipHeight: 1500,
        estimatedChainHeight: 3000,
        peerCount: 5,
      }),
    )
    expect(steps.map((s) => s.state)).toEqual(['done', 'active', 'pending', 'pending'])
    expect(steps[0].detail).toBe('5 peers')
    expect(steps[1].detail).toBe('1,500 / 3,000 blocks')
  })

  it('marks headers done and filters active on SyncedHeaders', () => {
    const steps = buildWarmupSteps(
      WalletSyncPhase.SyncedHeaders,
      false,
      false,
      makeSync({ phase: WalletSyncPhase.SyncedHeaders, tipHeight: 2000, peerCount: 3 }),
    )
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'active', 'pending'])
    expect(steps[1].detail).toBe('2,000 blocks')
    expect(steps[2].detail).toBeNull()
  })

  it('tracks filter checkpoint and filter header phases', () => {
    const checkpt = buildWarmupSteps(
      WalletSyncPhase.SyncingCfcheckpt,
      false,
      false,
      makeSync({ phase: WalletSyncPhase.SyncingCfcheckpt, tipHeight: 2000 }),
    )
    expect(checkpt.map((s) => s.state)).toEqual(['done', 'done', 'active', 'pending'])
    expect(checkpt[2].detail).toBe(WARMUP_COPY.checkpointsDetail)

    const cfheaders = buildWarmupSteps(
      WalletSyncPhase.SyncingCfheaders,
      false,
      false,
      makeSync({ phase: WalletSyncPhase.SyncingCfheaders, cfheadersHeight: 800, tipHeight: 2000 }),
    )
    expect(cfheaders.map((s) => s.state)).toEqual(['done', 'done', 'active', 'pending'])
    expect(cfheaders[2].detail).toBe('800 / 2,000 filters')
  })

  it('tracks compact filter scan phase', () => {
    const steps = buildWarmupSteps(
      WalletSyncPhase.SyncingCfilters,
      false,
      false,
      makeSync({ phase: WalletSyncPhase.SyncingCfilters, cfilterScanHeight: 900, tipHeight: 2000 }),
    )
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'active'])
    expect(steps[1].detail).toBe('2,000 blocks')
    expect(steps[2].detail).toBe('2,000 filters')
    expect(steps[3].detail).toBe('900 / 2,000 blocks')
  })

  it('marks all steps done when complete and omits zero tipHeight counts', () => {
    const full = buildWarmupSteps(
      WalletSyncPhase.Synced,
      true,
      false,
      makeSync({ phase: WalletSyncPhase.Synced, tipHeight: 2500, peerCount: 1 }),
    )
    expect(full.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done'])
    expect(full[0].detail).toBe('1 peer')
    expect(full[1].detail).toBe('2,500 blocks')
    expect(full[2].detail).toBe('2,500 filters')
    expect(full[3].detail).toBe('2,500 blocks')

    const empty = buildWarmupSteps(
      WalletSyncPhase.SyncingCfilters,
      true,
      false,
      makeSync({ tipHeight: 0, peerCount: 0 }),
    )
    expect(empty.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done'])
    expect(empty.map((s) => s.detail)).toEqual([null, null, null, null])
  })
})

describe('resolveWarmupContinueLabel', () => {
  it('returns Continue anyway when paused or errorText is present', () => {
    expect(resolveWarmupContinueLabel({ isPaused: true, errorText: null })).toBe(
      WARMUP_COPY.continueAnywayCta,
    )
    expect(resolveWarmupContinueLabel({ isPaused: false, errorText: 'boom' })).toBe(
      WARMUP_COPY.continueAnywayCta,
    )
    expect(resolveWarmupContinueLabel({ isPaused: true, errorText: 'boom' })).toBe(
      WARMUP_COPY.continueAnywayCta,
    )
  })

  it('returns Continue in background when active and error-free', () => {
    expect(resolveWarmupContinueLabel({ isPaused: false, errorText: null })).toBe(
      WARMUP_COPY.continueInBackgroundCta,
    )
  })
})

describe('resolveWarmupDismissPhase', () => {
  it('returns inactive when already inactive or on connection settings route', () => {
    expect(resolveWarmupDismissPhase('inactive', false)).toBe('inactive')
    expect(resolveWarmupDismissPhase('active', true)).toBe('inactive')
    expect(resolveWarmupDismissPhase('completing', true)).toBe('inactive')
  })

  it('returns exiting for active/completing/exiting phases off connection settings', () => {
    expect(resolveWarmupDismissPhase('active', false)).toBe('exiting')
    expect(resolveWarmupDismissPhase('completing', false)).toBe('exiting')
    expect(resolveWarmupDismissPhase('exiting', false)).toBe('exiting')
  })
})

describe('shouldStartWarmupOnEntry', () => {
  it('returns false in rpc mode regardless of sync status', () => {
    expect(shouldStartWarmupOnEntry('rpc', 'wallet-1', makeSync())).toBe(false)
    expect(shouldStartWarmupOnEntry('rpc', 'wallet-1', undefined)).toBe(false)
  })

  it('returns false when no wallet is selected', () => {
    expect(shouldStartWarmupOnEntry('p2p', null, makeSync())).toBe(false)
  })

  it('returns false when selected wallet is already synced', () => {
    expect(
      shouldStartWarmupOnEntry('p2p', 'wallet-1', makeSync({ phase: WalletSyncPhase.Synced })),
    ).toBe(false)
  })

  it('returns true when p2p sync belongs to a different wallet even if synced', () => {
    expect(
      shouldStartWarmupOnEntry(
        'p2p',
        'wallet-1',
        makeSync({ walletId: 'wallet-2', phase: WalletSyncPhase.Synced }),
      ),
    ).toBe(true)
  })

  it('returns true when sync is missing or in any non-synced phase for p2p', () => {
    expect(shouldStartWarmupOnEntry('p2p', 'wallet-1', undefined)).toBe(true)
    const activePhases = [
      WalletSyncPhase.Idle,
      WalletSyncPhase.Stopped,
      WalletSyncPhase.Connecting,
      WalletSyncPhase.SyncingHeaders,
      WalletSyncPhase.SyncedHeaders,
      WalletSyncPhase.SyncingCfcheckpt,
      WalletSyncPhase.SyncingCfheaders,
      WalletSyncPhase.SyncingCfilters,
    ]
    for (const phase of activePhases) {
      expect(shouldStartWarmupOnEntry('p2p', 'wallet-1', makeSync({ phase }))).toBe(true)
    }
  })
})

describe('isWarmupSyncCompleteForWallet', () => {
  it('returns true only when walletId matches and phase is Synced', () => {
    expect(
      isWarmupSyncCompleteForWallet('wallet-1', makeSync({ phase: WalletSyncPhase.Synced })),
    ).toBe(true)
  })

  it('returns false for null wallet, mismatched wallet, or non-synced phases', () => {
    expect(isWarmupSyncCompleteForWallet(null, makeSync({ phase: WalletSyncPhase.Synced }))).toBe(false)
    expect(isWarmupSyncCompleteForWallet('wallet-1', undefined)).toBe(false)
    expect(
      isWarmupSyncCompleteForWallet(
        'wallet-1',
        makeSync({ walletId: 'wallet-2', phase: WalletSyncPhase.Synced }),
      ),
    ).toBe(false)
    expect(
      isWarmupSyncCompleteForWallet(
        'wallet-1',
        makeSync({ phase: WalletSyncPhase.SyncingCfilters }),
      ),
    ).toBe(false)
  })
})

describe('isWarmupSyncPaused', () => {
  it('returns true immediately when sync is disabled and phase is inactive', () => {
    expect(isWarmupSyncPaused(undefined, false, 0)).toBe(true)
    expect(isWarmupSyncPaused(makeSync({ phase: WalletSyncPhase.Idle }), false, 0)).toBe(true)
    expect(isWarmupSyncPaused(makeSync({ phase: WalletSyncPhase.Stopped }), false, 100)).toBe(true)
  })

  it('respects autostart grace window when sync is enabled', () => {
    const stopped = makeSync({ phase: WalletSyncPhase.Stopped })
    expect(isWarmupSyncPaused(stopped, true, WARMUP_AUTOSTART_GRACE_MS - 1)).toBe(false)
    expect(isWarmupSyncPaused(stopped, true, WARMUP_AUTOSTART_GRACE_MS)).toBe(true)
    expect(isWarmupSyncPaused(undefined, true, WARMUP_AUTOSTART_GRACE_MS)).toBe(true)
  })

  it('returns false during active or synced phases regardless of syncEnabled or elapsed time', () => {
    for (const phase of [
      WalletSyncPhase.Connecting,
      WalletSyncPhase.SyncingHeaders,
      WalletSyncPhase.SyncedHeaders,
      WalletSyncPhase.SyncingCfcheckpt,
      WalletSyncPhase.SyncingCfheaders,
      WalletSyncPhase.SyncingCfilters,
      WalletSyncPhase.Synced,
    ]) {
      expect(isWarmupSyncPaused(makeSync({ phase }), false, 10_000)).toBe(false)
      expect(isWarmupSyncPaused(makeSync({ phase }), true, 10_000)).toBe(false)
    }
  })
})

describe('computeCompletionHoldMs', () => {
  it('returns 0 when overlay was never shown', () => {
    expect(computeCompletionHoldMs(null, 5000)).toBe(0)
  })

  it('enforces minimum display duration before exiting', () => {
    expect(computeCompletionHoldMs(1000, 1000)).toBe(WARMUP_MIN_DISPLAY_MS)
    expect(computeCompletionHoldMs(1000, 1100)).toBe(WARMUP_MIN_DISPLAY_MS - 100)
    expect(computeCompletionHoldMs(1000, 900)).toBe(WARMUP_MIN_DISPLAY_MS)
  })

  it('falls back to completion hold duration once min display time is met', () => {
    expect(computeCompletionHoldMs(1000, 1300)).toBe(WARMUP_COMPLETE_HOLD_MS)
    expect(computeCompletionHoldMs(1000, 5000)).toBe(WARMUP_COMPLETE_HOLD_MS)
  })
})

describe('clampMonotonicProgress', () => {
  it('clamps values to [0, 1] and preserves monotonicity unless resetAllowed is true', () => {
    expect(clampMonotonicProgress(0.4, -0.5, false)).toBe(0.4)
    expect(clampMonotonicProgress(0.4, 1.5, false)).toBe(1)
    expect(clampMonotonicProgress(0.4, 0.25, false)).toBe(0.4)
    expect(clampMonotonicProgress(0.4, 0.65, false)).toBe(0.65)
    expect(clampMonotonicProgress(0.4, Number.NaN, false)).toBe(0.4)
    expect(clampMonotonicProgress(0.8, 0.1, true)).toBe(0.1)
    expect(clampMonotonicProgress(0.8, -0.2, true)).toBe(0)
  })
})

describe('describeWarmupSync', () => {
  it('treats mismatched walletId status as initial connecting state', () => {
    const stale = makeSync({
      walletId: 'wallet-2',
      phase: WalletSyncPhase.Synced,
      peerCount: 8,
      phaseEtaMs: 5000,
      lastError: 'old error',
    })

    const descriptor = describeWarmupSync(stale, 'wallet-1', {
      syncEnabled: true,
      elapsedMs: 100,
    })

    expect(descriptor.phaseKey).toBe('connecting')
    expect(descriptor.eyebrow).toBe(WARMUP_COPY.activeEyebrow)
    expect(descriptor.title).toBe(WARMUP_COPY.connectingTitle)
    expect(descriptor.subtitle).toBe(WARMUP_COPY.connectingSubtitle)
    expect(descriptor.progress).toBe(0.02)
    expect(descriptor.peerCount).toBe(0)
    expect(descriptor.peerCountText).toBe('0 peers')
    expect(descriptor.counterText).toBeNull()
    expect(descriptor.etaText).toBeNull()
    expect(descriptor.errorText).toBeNull()
    expect(descriptor.isComplete).toBe(false)
    expect(descriptor.isPaused).toBe(false)
    expect(descriptor.steps.map((s) => s.state)).toEqual(['active', 'pending', 'pending', 'pending'])
  })

  it('describes paused state when sync is disabled or grace elapsed', () => {
    const stopped = makeSync({ phase: WalletSyncPhase.Stopped, peerCount: 0, phaseEtaMs: 5000 })

    const disabledDescriptor = describeWarmupSync(stopped, 'wallet-1', {
      syncEnabled: false,
      elapsedMs: 0,
    })
    expect(disabledDescriptor.phaseKey).toBe('paused')
    expect(disabledDescriptor.eyebrow).toBe(WARMUP_COPY.pausedEyebrow)
    expect(disabledDescriptor.isPaused).toBe(true)
    expect(disabledDescriptor.indeterminate).toBe(false)
    expect(disabledDescriptor.title).toBe(WARMUP_COPY.pausedTitle)
    expect(disabledDescriptor.subtitle).toBe(WARMUP_COPY.pausedSubtitle)
    expect(disabledDescriptor.etaText).toBeNull()
    expect(disabledDescriptor.steps.map((s) => s.state)).toEqual([
      'paused',
      'pending',
      'pending',
      'pending',
    ])

    const timedOutDescriptor = describeWarmupSync(stopped, 'wallet-1', {
      syncEnabled: true,
      elapsedMs: WARMUP_AUTOSTART_GRACE_MS,
    })
    expect(timedOutDescriptor.phaseKey).toBe('paused')
    expect(timedOutDescriptor.isPaused).toBe(true)
    expect(timedOutDescriptor.title).toBe(WARMUP_COPY.pausedTitle)
    expect(timedOutDescriptor.etaText).toBeNull()
  })

  it('describes connecting phase and omits unavailable ETA', () => {
    const connecting = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.Connecting, peerCount: 1, phaseEtaMs: null }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 500 },
    )
    expect(connecting.phaseKey).toBe('connecting')
    expect(connecting.eyebrow).toBe(WARMUP_COPY.activeEyebrow)
    expect(connecting.title).toBe(WARMUP_COPY.connectingTitle)
    expect(connecting.subtitle).toBe(WARMUP_COPY.connectingSubtitle)
    expect(connecting.progress).toBe(0.03)
    expect(connecting.indeterminate).toBe(true)
    expect(connecting.peerCount).toBe(1)
    expect(connecting.peerCountText).toBe('1 peer')
    expect(connecting.counterText).toBeNull()
    expect(connecting.etaText).toBeNull()

    const zeroEta = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.Connecting, phaseEtaMs: 0 }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 500 },
    )
    expect(zeroEta.etaText).toBeNull()

    const invalidEta = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.Connecting, phaseEtaMs: Number.NaN }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 500 },
    )
    expect(invalidEta.etaText).toBeNull()
  })

  it('describes header sync and synced-headers phases with formatted ETA and counters', () => {
    const syncingHeaders = describeWarmupSync(
      makeSync({
        phase: WalletSyncPhase.SyncingHeaders,
        tipHeight: 1000,
        estimatedChainHeight: 2000,
        phaseEtaMs: 65_000,
      }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(syncingHeaders.phaseKey).toBe('headers')
    expect(syncingHeaders.title).toBe(WARMUP_COPY.headersTitle)
    expect(syncingHeaders.subtitle).toBe(WARMUP_COPY.headersSubtitle)
    expect(syncingHeaders.indeterminate).toBe(false)
    expect(syncingHeaders.progress).toBeCloseTo(0.175, 5)
    expect(syncingHeaders.counterText).toBe('1,000 / 2,000 blocks')
    expect(syncingHeaders.etaText).toBe('1m 5s')

    const syncedHeaders = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.SyncedHeaders, tipHeight: 2000, phaseEtaMs: null }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(syncedHeaders.phaseKey).toBe('headers')
    expect(syncedHeaders.title).toBe(WARMUP_COPY.headersTitle)
    expect(syncedHeaders.progress).toBe(0.32)
    expect(syncedHeaders.indeterminate).toBe(true)
    expect(syncedHeaders.counterText).toBeNull()
    expect(syncedHeaders.etaText).toBeNull()
    expect(syncedHeaders.steps.map((s) => s.state)).toEqual(['done', 'done', 'active', 'pending'])
  })

  it('describes filter checkpoint and filter header phases', () => {
    const cfcheckpt = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.SyncingCfcheckpt }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(cfcheckpt.phaseKey).toBe('filters')
    expect(cfcheckpt.title).toBe(WARMUP_COPY.filtersTitle)
    expect(cfcheckpt.subtitle).toBe(WARMUP_COPY.filtersSubtitle)
    expect(cfcheckpt.progress).toBe(0.35)
    expect(cfcheckpt.indeterminate).toBe(true)
    expect(cfcheckpt.counterText).toBe(WARMUP_COPY.checkpointsDetail)

    const cfheaders = describeWarmupSync(
      makeSync({
        phase: WalletSyncPhase.SyncingCfheaders,
        cfheadersHeight: 1000,
        tipHeight: 2000,
        phaseEtaMs: 30_000,
      }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(cfheaders.phaseKey).toBe('filters')
    expect(cfheaders.title).toBe(WARMUP_COPY.filtersTitle)
    expect(cfheaders.indeterminate).toBe(false)
    expect(cfheaders.progress).toBeCloseTo(0.525, 5)
    expect(cfheaders.counterText).toBe('1,000 / 2,000 filters')
    expect(cfheaders.etaText).toBe('30s')
  })

  it('describes compact filter scan phase and surfaces sync errors', () => {
    const scan = describeWarmupSync(
      makeSync({
        phase: WalletSyncPhase.SyncingCfilters,
        cfilterScanHeight: 1000,
        tipHeight: 2000,
        phaseEtaMs: 12_000,
        lastError: 'Peer timeout',
      }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(scan.phaseKey).toBe('scan')
    expect(scan.title).toBe(WARMUP_COPY.scanTitle)
    expect(scan.subtitle).toBe(WARMUP_COPY.scanSubtitle)
    expect(scan.indeterminate).toBe(false)
    expect(scan.progress).toBeCloseTo(0.845, 5)
    expect(scan.counterText).toBe('1,000 / 2,000 blocks')
    expect(scan.etaText).toBe('12s')
    expect(scan.errorText).toBe('Peer timeout')
  })

  it('describes synced and forceComplete states with null ETA and cleared errors', () => {
    const synced = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.Synced, tipHeight: 2500, peerCount: 4, phaseEtaMs: 5000 }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 2000 },
    )
    expect(synced.phaseKey).toBe('complete')
    expect(synced.eyebrow).toBe(WARMUP_COPY.completeEyebrow)
    expect(synced.title).toBe(WARMUP_COPY.completeTitle)
    expect(synced.subtitle).toBe(WARMUP_COPY.completeSubtitle)
    expect(synced.isComplete).toBe(true)
    expect(synced.progress).toBe(1)
    expect(synced.indeterminate).toBe(false)
    expect(synced.isPaused).toBe(false)
    expect(synced.peerCount).toBe(4)
    expect(synced.peerCountText).toBe('4 peers')
    expect(synced.counterText).toBeNull()
    expect(synced.etaText).toBeNull()
    expect(synced.errorText).toBeNull()
    expect(synced.steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done'])

    const forced = describeWarmupSync(
      makeSync({
        phase: WalletSyncPhase.SyncingCfilters,
        lastError: 'transient error',
        phaseEtaMs: 5000,
        tipHeight: 0,
      }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 2000, forceComplete: true },
    )
    expect(forced.phaseKey).toBe('complete')
    expect(forced.title).toBe(WARMUP_COPY.completeTitle)
    expect(forced.isComplete).toBe(true)
    expect(forced.progress).toBe(1)
    expect(forced.counterText).toBeNull()
    expect(forced.etaText).toBeNull()
    expect(forced.errorText).toBeNull()
    expect(forced.steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done'])
  })
})
