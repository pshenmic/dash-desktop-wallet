import { SURFACE_PANEL, SURFACE_SECTION } from '@renderer/constants/surfaces'
import type { WarmupStepId } from '@renderer/types/warmup'

export const WARMUP_MIN_DISPLAY_MS = 700
export const WARMUP_COMPLETE_HOLD_MS = 520
export const WARMUP_EXIT_FADE_MS = 420
export const WARMUP_AUTOSTART_GRACE_MS = 2800
export const WARMUP_SMOOTH_TAU_MS = 260

export const WARMUP_BYPASSED_PATHS = ['/create-wallet', '/connection-settings'] as const

export const WARMUP_STEP_ORDER: readonly WarmupStepId[] = [
  'connecting',
  'headers',
  'filters',
  'scan',
] as const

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
  activeEyebrow: 'P2P Network Sync',
  pausedEyebrow: 'P2P Sync Paused',
  completeEyebrow: 'P2P Network Ready',
  connectingTitle: 'Connecting to peers',
  connectingSubtitle: 'Establishing direct connections to the Dash P2P network.',
  headersTitle: 'Syncing block headers',
  headersSubtitle: 'Verifying the block header chain from network peers.',
  filtersTitle: 'Syncing block filters',
  filtersSubtitle: 'Downloading compact block filter headers.',
  scanTitle: 'Scanning wallet',
  scanSubtitle: 'Checking compact block filters for your wallet activity.',
  completeTitle: 'Wallet synchronized',
  completeSubtitle: 'Your wallet is up to date with the Dash network.',
  pausedTitle: 'Sync paused',
  pausedSubtitle: 'Resume P2P synchronization or continue to your wallet.',
  steps: {
    connecting: 'Connect to peers',
    headers: 'Sync block headers',
    filters: 'Sync block filters',
    scan: 'Scan wallet blocks',
  },
  checkpointsDetail: 'Checkpoints',
  blocksUnit: 'blocks',
  filtersUnit: 'filters',
  peerSingular: 'peer',
  peerPlural: 'peers',
  etaPrefix: 'Est. remaining',
  errorAlertTitle: 'Synchronization error',
  resumeCta: 'Resume sync',
  resumingCta: 'Resuming…',
  continueInBackgroundCta: 'Continue in background',
  continueAnywayCta: 'Continue anyway',
  connectionSettingsCta: 'Connection Settings',
  lockLabel: 'Lock Wallet',
  walletFallbackName: 'Wallet',
  progressAriaLabel: 'P2P synchronization progress',
  resumeErrorPrefix: '**Could not resume sync**',
} as const

export const WARMUP_CLASSES = {
  overlay:
    'fixed inset-x-0 bottom-0 top-[var(--titlebar-h)] z-50 flex flex-col justify-between overflow-hidden select-none bg-white dark:[background:linear-gradient(180deg,var(--color-dash-primary-dark-blue)_0%,var(--color-dash-blue-800)_100%)] overlay-fade-in transition-[opacity,transform] ease-out',
  ambientGlowBase:
    'pointer-events-none absolute top-1/2 left-1/2 h-[34rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-700',
  ambientGlowActive: 'bg-dash-brand/10 dark:bg-dash-mint/10',
  ambientGlowComplete: 'bg-dash-green/12 dark:bg-dash-mint/16',
  ambientGlowPaused: 'bg-dash-orange/12 dark:bg-dash-orange/14',
  header: 'relative z-10 flex items-center justify-between px-12 pt-12',
  headerWalletChip:
    'inline-flex h-12 items-center gap-2.5 rounded-[.9375rem] dash-block dash-black-border px-4',
  networkBadge:
    'rounded-full bg-dash-brand/10 px-2.5 py-0.5 text-[0.75rem] font-bold text-dash-brand dark:bg-dash-mint/15 dark:text-dash-mint',
  headerIconButton:
    'flex size-12 cursor-pointer items-center justify-center rounded-[.9375rem] dash-block dash-black-border transition-colors hover:bg-dash-primary-dark-blue/8 dark:hover:bg-white/10',
  headerTextButton:
    'flex h-12 cursor-pointer items-center gap-2 rounded-[.9375rem] dash-block dash-black-border px-4 transition-colors hover:bg-dash-primary-dark-blue/8 dark:hover:bg-white/10',
  main: 'relative z-10 flex flex-1 items-center justify-center px-12 py-6',
  card: `${SURFACE_PANEL} flex w-full max-w-[31rem] flex-col gap-5 p-6!`,
  logoTile:
    'flex size-12 shrink-0 items-center justify-center rounded-[.9375rem] bg-dash-brand/10 dark:bg-dash-mint/12',
  completeTile:
    'success-pop flex size-12 shrink-0 items-center justify-center rounded-[.9375rem] bg-dash-green-15 text-dash-green ring-1 ring-dash-green/35 dark:bg-dash-mint/15 dark:text-dash-mint dark:ring-dash-mint/35',
  progressTrack:
    'relative h-2 w-full overflow-hidden rounded-full bg-dash-primary-dark-blue/8 dark:bg-white/10',
  progressFill: 'h-full rounded-full transition-[width,background-color] duration-150 ease-out',
  progressShimmer:
    'sync-shimmer pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-dash-brand/30 to-transparent dark:via-dash-mint/35',
  stepsContainer: `${SURFACE_SECTION} flex flex-col gap-2.5`,
  stepRow: 'flex items-center justify-between gap-3',
  stepCircleDone:
    'flex size-5 shrink-0 items-center justify-center rounded-full bg-dash-green-15 text-dash-green dark:bg-dash-mint/15 dark:text-dash-mint',
  stepCircleActive:
    'flex size-5 shrink-0 items-center justify-center rounded-full bg-dash-brand/10 dark:bg-dash-mint/10',
  stepCirclePaused:
    'flex size-5 shrink-0 items-center justify-center rounded-full bg-dash-orange-15 text-dash-orange',
  stepCirclePending:
    'flex size-5 shrink-0 items-center justify-center rounded-full border border-dash-primary-dark-blue/15 dark:border-white/20',
  actionButton: 'normal-case! h-10 rounded-[.9375rem] px-4',
} as const
