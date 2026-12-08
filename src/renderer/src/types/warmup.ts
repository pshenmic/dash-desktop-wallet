export type WarmupPhaseKey = 'connecting' | 'headers' | 'filters' | 'scan' | 'complete' | 'paused'

export type WarmupGatePhase = 'inactive' | 'active' | 'completing' | 'exiting'

export interface WarmupSyncDescriptor {
  phaseKey: WarmupPhaseKey
  title: string
  progress: number
  indeterminate: boolean
  isComplete: boolean
  isPaused: boolean
  etaText: string | null
  errorText: string | null
}

export interface DescribeWarmupSyncOptions {
  syncEnabled: boolean
  elapsedMs: number
  forceComplete?: boolean
}

export interface WarmupAuroraBackgroundProps {
  isComplete: boolean
}

export interface WarmupOrbitalLoaderProps {
  progress: number
  indeterminate: boolean
  isComplete: boolean
  isPaused: boolean
  hasError: boolean
}

export interface P2pWarmupScreenProps {
  gatePhase: WarmupGatePhase
}

export interface UseWarmupGateResult {
  phase: WarmupGatePhase
  isBlockingShell: boolean
  showOverlay: boolean
  shouldMountShellUnderneath: boolean
}
