import {
  BLOCK_CHECKPOINTS,
  DASH_BLOCK_TIME_SECS,
  ENABLED_MASTERNODE_STATUS,
  MAX_BLOCK_HEIGHT,
  RESCAN_SAFETY_MARGIN_SECS,
  SYNC_STALL_THRESHOLD_MS,
  WARNING_SEVERITY_ORDER,
} from '../constants/walletRepair'
import type {NetworkMasternode} from '../types/Masternode'
import type {Network} from '../types/Network'
import type {
  AbandonEligibilityInput,
  MasternodeCounts,
  NodeWarning,
  RescanState,
  TipClock,
  WarningInputs,
} from '../types/WalletRepair'

export function parseBlockHeight(input: string): number | null {
  const trimmed = input.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_BLOCK_HEIGHT) return null
  return value
}

export function isPrereleaseVersion(version: string): boolean {
  const trimmed = version.trim()
  return trimmed.includes('-') || trimmed.startsWith('0.')
}

export function checkpointHeightForTime(unixSecs: number, network: Network): number {
  const points = BLOCK_CHECKPOINTS[network]
  let best = points[0]!.height
  for (const point of points) {
    if (point.time <= unixSecs) best = point.height
    else break
  }
  return best
}

export function checkpointTimeForHeight(height: number, network: Network): number | null {
  const points = BLOCK_CHECKPOINTS[network]
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!
    if (height === current.height) return current.time
    const next = points[i + 1]
    if (next && height > current.height && height < next.height) {
      const ratio = (height - current.height) / (next.height - current.height)
      return Math.round(current.time + (next.time - current.time) * ratio)
    }
  }
  return null
}

export function estimateHeightFromDate(date: Date, network: Network, tip: TipClock): number {
  const targetSecs = Math.floor(date.getTime() / 1000) - RESCAN_SAFETY_MARGIN_SECS
  const checkpoint = checkpointHeightForTime(targetSecs, network)
  if (tip.height == null || tip.time == null || tip.height <= 0) {
    return checkpoint
  }
  const blocksBack = Math.max(0, Math.ceil((tip.time - targetSecs) / DASH_BLOCK_TIME_SECS))
  const fromTip = Math.max(1, tip.height - blocksBack)
  return Math.max(1, Math.min(checkpoint, fromTip))
}

export function estimateDateFromHeight(height: number, network: Network, tip: TipClock): Date | null {
  if (tip.height != null && height > tip.height) return null
  const known = checkpointTimeForHeight(height, network)
  if (known != null) return new Date(known * 1000)
  if (tip.height == null || tip.time == null) return null
  return new Date((tip.time - (tip.height - height) * DASH_BLOCK_TIME_SECS) * 1000)
}

export function formatPeerBytes(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.floor(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function formatPeerDuration(secs: number | null): string {
  if (secs == null || !Number.isFinite(secs) || secs < 0) return '—'
  const total = Math.floor(secs)
  const d = Math.floor(total / 86_400)
  const h = Math.floor((total % 86_400) / 3_600)
  const m = Math.floor((total % 3_600) / 60)
  const s = total % 60
  const parts: string[] = []
  if (d > 0) parts.push(`${d}d`)
  if (h > 0) parts.push(`${h}h`)
  if (m > 0) parts.push(`${m}m`)
  if (s > 0 || parts.length === 0) parts.push(`${s}s`)
  return parts.join(' ')
}

export function buildNodeWarnings(inputs: WarningInputs): NodeWarning[] {
  const warnings: NodeWarning[] = []
  const totalPeers = Math.max(inputs.lockPeerCount, inputs.peerCount)

  if (totalPeers === 0) {
    warnings.push({
      code: 'noPeers',
      message: 'No P2P peers connected.',
    })
  }

  const syncing =
    inputs.syncPhase === 'syncing-headers' ||
    inputs.syncPhase === 'syncing-cfcheckpt' ||
    inputs.syncPhase === 'syncing-cfheaders' ||
    inputs.syncPhase === 'syncing-cfilters'

  if (
    inputs.connectionType === 'p2p' &&
    syncing &&
    inputs.nowMs - inputs.syncUpdatedAt > SYNC_STALL_THRESHOLD_MS
  ) {
    const stalledSecs = Math.round((inputs.nowMs - inputs.syncUpdatedAt) / 1000)
    warnings.push({
      code: 'syncStalled',
      message: `Sync stalled for ${stalledSecs}s.`,
    })
  } else if (inputs.lastError) {
    warnings.push({
      code: 'syncStalled',
      message: inputs.lastError,
    })
  }

  if (inputs.platformStatus === 'unavailable' || inputs.platformQuorumCount === 0) {
    warnings.push({
      code: 'platformContextUnavailable',
      message: 'Platform quorum keys unavailable.',
    })
  }

  if (isPrereleaseVersion(inputs.appVersion)) {
    warnings.push({
      code: 'prereleaseBuild',
      message: `Pre-release build (${inputs.appVersion}).`,
    })
  }

  return warnings.sort(
    (a, b) => WARNING_SEVERITY_ORDER.indexOf(a.code) - WARNING_SEVERITY_ORDER.indexOf(b.code),
  )
}

export function highestSeverityWarning(warnings: NodeWarning[]): NodeWarning | null {
  if (warnings.length === 0) return null
  const sorted = [...warnings].sort(
    (a, b) => WARNING_SEVERITY_ORDER.indexOf(a.code) - WARNING_SEVERITY_ORDER.indexOf(b.code),
  )
  return sorted[0] ?? null
}

export function canAbandonTransaction(tx: AbandonEligibilityInput): boolean {
  if (tx.blockHeight > 0) return false
  if (tx.instantLocked || tx.chainlocked) return false
  if (tx.isLocal === false) return false
  return true
}

export function computeMasternodeCounts(
  list: NetworkMasternode[] | null,
): {masternodes: MasternodeCounts; evonodes: MasternodeCounts} | null {
  if (list == null) return null
  const masternodes: MasternodeCounts = {total: 0, enabled: 0}
  const evonodes: MasternodeCounts = {total: 0, enabled: 0}

  for (const node of list) {
    const bucket = node.type === 'Evo' ? evonodes : masternodes
    bucket.total += 1
    if (node.status === ENABLED_MASTERNODE_STATUS) bucket.enabled += 1
  }

  return {masternodes, evonodes}
}

export function rescanProgressFraction(state: RescanState): number | null {
  if (!state.active || state.currentHeight == null || state.targetHeight == null) return null
  const span = state.targetHeight - state.fromHeight
  if (span <= 0) return null
  return Math.min(1, Math.max(0, (state.currentHeight - state.fromHeight) / span))
}
