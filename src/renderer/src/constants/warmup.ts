export const WARMUP_MIN_DISPLAY_MS = 700
export const WARMUP_COMPLETE_HOLD_MS = 520
export const WARMUP_EXIT_FADE_MS = 420
export const WARMUP_AUTOSTART_GRACE_MS = 2800
export const WARMUP_SMOOTH_TAU_MS = 260

export const WARMUP_BYPASSED_PATHS = ['/create-wallet', '/connection-settings'] as const

const RING_SIZE = 232
const RING_STROKE_WIDTH = 6
const RING_RADIUS = 104

export const WARMUP_RING_GEOMETRY = {
  size: RING_SIZE,
  center: RING_SIZE / 2,
  strokeWidth: RING_STROKE_WIDTH,
  radius: RING_RADIUS,
  circumference: 2 * Math.PI * RING_RADIUS,
  indeterminateArcRatio: 0.24,
  orbGlowRadius: 7,
  orbCoreRadius: 3.5,
} as const

export const WARMUP_PROGRESS_BOUNDS = {
  initial: 0.02,
  connecting: 0.03,
  headersEnd: 0.32,
  filtersStart: 0.35,
  filtersEnd: 0.70,
  scanEnd: 0.99,
  complete: 1,
} as const

export const WARMUP_COPY = {
  connectingTitle: 'Connecting to network',
  headersTitle: 'Syncing headers',
  filtersTitle: 'Syncing filters',
  scanTitle: 'Scanning wallet',
  completeTitle: 'Synchronized',
  pausedTitle: 'Sync paused',
  resumeCta: 'Resume Sync',
  resumingCta: 'Resuming…',
  switchToRpcCta: 'Use Dashscan RPC',
  connectionSettingsCta: 'Connection Settings',
  lockLabel: 'Lock Wallet',
  etaLabel: 'ETA',
} as const
