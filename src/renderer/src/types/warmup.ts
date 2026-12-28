export type WarmupPhaseKey = 'connecting' | 'headers' | 'filters' | 'scan' | 'complete' | 'paused'

export type WarmupGatePhase = 'inactive' | 'active' | 'completing' | 'exiting'

export type WarmupStepId = 'connecting' | 'headers' | 'filters' | 'scan'

export type WarmupStepState = 'done' | 'active' | 'pending' | 'paused'

export interface WarmupStepItem {
  id: WarmupStepId
  label: string
  state: WarmupStepState
  detail: string | null
}

export interface WarmupSyncDescriptor {
  phaseKey: WarmupPhaseKey
  eyebrow: string
  title: string
  subtitle: string
  progress: number
  indeterminate: boolean
  isComplete: boolean
  isPaused: boolean
  steps: readonly WarmupStepItem[]
  counterText: string | null
  peerCount: number
  peerCountText: string
  etaText: string | null
  errorText: string | null
}

export interface DescribeWarmupSyncOptions {
  syncEnabled: boolean
  elapsedMs: number
  forceComplete?: boolean
}

export interface WarmupStepListProps {
  steps: readonly WarmupStepItem[]
}

export interface P2pWarmupScreenProps {
  gatePhase: WarmupGatePhase
  onDismiss: () => void
}

export interface UseWarmupGateResult {
  phase: WarmupGatePhase
  isBlockingShell: boolean
  showOverlay: boolean
  shouldMountShellUnderneath: boolean
  dismiss: () => void
}

export interface WarmupSessionRecord {
  walletId: string
  mode: 'gated' | 'bypassed'
}
