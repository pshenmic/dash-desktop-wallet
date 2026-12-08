import { describe, expect, it } from 'vitest'
import { WalletSyncPhase, type WalletSyncStatus } from '../../src/renderer/src/api/types'
import {
  WARMUP_AUTOSTART_GRACE_MS,
  WARMUP_COMPLETE_HOLD_MS,
  WARMUP_COPY,
  WARMUP_MIN_DISPLAY_MS,
} from '../../src/renderer/src/constants/warmup'
import {
  clampMonotonicProgress,
  computeCompletionHoldMs,
  describeWarmupSync,
  isWarmupSyncCompleteForWallet,
  isWarmupSyncPaused,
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
    expect(descriptor.title).toBe(WARMUP_COPY.connectingTitle)
    expect(descriptor.progress).toBe(0.02)
    expect(descriptor.etaText).toBeNull()
    expect(descriptor.errorText).toBeNull()
    expect(descriptor.isComplete).toBe(false)
    expect(descriptor.isPaused).toBe(false)
  })

  it('describes paused state when sync is disabled or grace elapsed', () => {
    const stopped = makeSync({ phase: WalletSyncPhase.Stopped, peerCount: 0, phaseEtaMs: 5000 })

    const disabledDescriptor = describeWarmupSync(stopped, 'wallet-1', {
      syncEnabled: false,
      elapsedMs: 0,
    })
    expect(disabledDescriptor.phaseKey).toBe('paused')
    expect(disabledDescriptor.isPaused).toBe(true)
    expect(disabledDescriptor.indeterminate).toBe(false)
    expect(disabledDescriptor.title).toBe(WARMUP_COPY.pausedTitle)
    expect(disabledDescriptor.etaText).toBeNull()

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
    expect(connecting.title).toBe(WARMUP_COPY.connectingTitle)
    expect(connecting.progress).toBe(0.03)
    expect(connecting.indeterminate).toBe(true)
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

  it('describes header sync and synced-headers phases with formatted ETA when available', () => {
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
    expect(syncingHeaders.indeterminate).toBe(false)
    expect(syncingHeaders.progress).toBeCloseTo(0.175, 5)
    expect(syncingHeaders.etaText).toBe('1m 5s')

    const syncedHeaders = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.SyncedHeaders, phaseEtaMs: null }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(syncedHeaders.phaseKey).toBe('headers')
    expect(syncedHeaders.title).toBe(WARMUP_COPY.headersTitle)
    expect(syncedHeaders.progress).toBe(0.32)
    expect(syncedHeaders.indeterminate).toBe(true)
    expect(syncedHeaders.etaText).toBeNull()
  })

  it('describes filter checkpoint and filter header phases', () => {
    const cfcheckpt = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.SyncingCfcheckpt }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 1000 },
    )
    expect(cfcheckpt.phaseKey).toBe('filters')
    expect(cfcheckpt.title).toBe(WARMUP_COPY.filtersTitle)
    expect(cfcheckpt.progress).toBe(0.35)
    expect(cfcheckpt.indeterminate).toBe(true)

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
    expect(scan.indeterminate).toBe(false)
    expect(scan.progress).toBeCloseTo(0.845, 5)
    expect(scan.etaText).toBe('12s')
    expect(scan.errorText).toBe('Peer timeout')
  })

  it('describes synced and forceComplete states with null ETA and cleared errors', () => {
    const synced = describeWarmupSync(
      makeSync({ phase: WalletSyncPhase.Synced, tipHeight: 2500, phaseEtaMs: 5000 }),
      'wallet-1',
      { syncEnabled: true, elapsedMs: 2000 },
    )
    expect(synced.phaseKey).toBe('complete')
    expect(synced.title).toBe(WARMUP_COPY.completeTitle)
    expect(synced.isComplete).toBe(true)
    expect(synced.progress).toBe(1)
    expect(synced.indeterminate).toBe(false)
    expect(synced.isPaused).toBe(false)
    expect(synced.etaText).toBeNull()
    expect(synced.errorText).toBeNull()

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
    expect(forced.etaText).toBeNull()
    expect(forced.errorText).toBeNull()
  })
})
