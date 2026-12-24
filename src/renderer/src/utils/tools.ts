import type { DetailedPeerInfo, Network, RescanState } from '@renderer/api/types'
import type { PeerSortKey, SortDirection } from '@renderer/types/Tools'

const DASH_BLOCK_TIME_SECS = 150
const RESCAN_SAFETY_MARGIN_SECS = 7 * 24 * 60 * 60

const BLOCK_CHECKPOINTS: Record<Network, ReadonlyArray<{ height: number; time: number }>> = {
  mainnet: [
    { height: 1, time: 1390103681 },
    { height: 500_000, time: 1465850400 },
    { height: 1_000_000, time: 1546992000 },
    { height: 1_500_000, time: 1625097600 },
    { height: 2_000_000, time: 1704067200 },
    { height: 2_200_000, time: 1735689600 },
  ],
  testnet: [
    { height: 1, time: 1398712771 },
    { height: 500_000, time: 1609459200 },
    { height: 1_000_000, time: 1688169600 },
    { height: 1_200_000, time: 1719792000 },
    { height: 1_350_000, time: 1743465600 },
  ],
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

export function formatUnixDate(unixSecs: number): string {
  return new Date(unixSecs * 1000).toLocaleString()
}

export function sortPeers(
  peers: DetailedPeerInfo[],
  key: PeerSortKey,
  direction: SortDirection,
): DetailedPeerInfo[] {
  const factor = direction === 'asc' ? 1 : -1
  return [...peers].sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (av == null && bv == null) return 0
    if (av == null) return 1
    if (bv == null) return -1
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * factor
    }
    return String(av).localeCompare(String(bv)) * factor
  })
}

export function estimateHeightFromDate(
  dateStr: string,
  network: Network,
  tipHeight: number | null,
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) return null
  const targetSecs = Math.floor(date.getTime() / 1000) - RESCAN_SAFETY_MARGIN_SECS
  const points = BLOCK_CHECKPOINTS[network]
  let best = points[0]!.height
  for (const point of points) {
    if (point.time <= targetSecs) best = point.height
    else break
  }
  if (tipHeight != null && tipHeight > 0) {
    const nowSecs = Math.floor(Date.now() / 1000)
    const blocksBack = Math.max(0, Math.ceil((nowSecs - targetSecs) / DASH_BLOCK_TIME_SECS))
    return Math.max(1, Math.min(best, tipHeight - blocksBack))
  }
  return best
}

export function parseRescanHeight(input: string): number | null {
  const trimmed = input.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value < 1 || value > 0xffff_ffff) return null
  return value
}

export function rescanPercent(state: RescanState): number | null {
  if (!state.active || state.currentHeight == null || state.targetHeight == null) return null
  const span = state.targetHeight - state.fromHeight
  if (span <= 0) return null
  return Math.round(Math.min(100, Math.max(0, ((state.currentHeight - state.fromHeight) / span) * 100)))
}

export function formatMasternodeRatio(counts: { total: number; enabled: number } | null): string {
  if (!counts) return '—'
  return `${counts.total.toLocaleString()} (${counts.enabled.toLocaleString()} enabled)`
}

export function formatServicesHex(services: bigint | null): string {
  if (services == null) return '—'
  return `0x${services.toString(16).padStart(16, '0')}`
}

export function isValidTxid(txid: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(txid.trim())
}
