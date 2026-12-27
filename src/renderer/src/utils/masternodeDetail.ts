import type {
  ImportedMasternodeKeyDto,
  MasternodeDto,
  MasternodeHistoryDto,
  MasternodeKeyRole,
  MasternodeStatsDto,
} from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import {
  NODE_HISTORY_BADGE_CLASSES,
  NODE_HISTORY_COPY,
  NODE_HISTORY_FILTERS,
  NODE_HISTORY_FILTER_LABELS,
  NODE_HISTORY_PERIOD_DAYS,
  NODE_INLINE_REMOVE_COPY,
  PROVIDER_TX_TYPE_LABELS,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
} from '@renderer/constants/masternodeDetail'
import {
  EVO_MASTERNODE_TYPE,
  MASTERNODE_COLLATERAL_DUFFS,
  REGULAR_MASTERNODE_TYPE,
  UNIX_SECOND_MS,
} from '@renderer/constants/masternodes'
import type {
  NodeChartRangeOptions,
  NodeChartScale,
  NodeCumulativeYieldData,
  NodeCumulativeYieldDatum,
  NodeHistoryFilter,
  NodeHistoryItem,
  NodeHistoryPeriod,
  NodeHistoryWindow,
  NodePayoutChartData,
  NodePayoutDatum,
  ResolvedLastPayout,
} from '@renderer/types/MasternodeDetail'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { calculateShareSummary, isSharedNode } from './masternodeNodes'

export function providerTxTypeLabel(type: string): string {
  const normalized = type.trim().toUpperCase()
  return PROVIDER_TX_TYPE_LABELS[normalized] ?? type
}

export function nodeHistoryBadgeClass(item: Pick<NodeHistoryItem, 'kind'> & { type?: string }): string {
  if (item.kind === 'payout') return NODE_HISTORY_BADGE_CLASSES.payout
  const normalized = item.type?.trim().toUpperCase() ?? ''
  switch (normalized) {
    case 'PROVIDER_REGISTRATION': return NODE_HISTORY_BADGE_CLASSES.PROVIDER_REGISTRATION
    case 'PROVIDER_UPDATE_REGISTRAR': return NODE_HISTORY_BADGE_CLASSES.PROVIDER_UPDATE_REGISTRAR
    case 'PROVIDER_UPDATE_SERVICE': return NODE_HISTORY_BADGE_CLASSES.PROVIDER_UPDATE_SERVICE
    case 'PROVIDER_UPDATE_REVOKE': return NODE_HISTORY_BADGE_CLASSES.PROVIDER_UPDATE_REVOKE
    case 'PROVIDER_DISSOLVE': return NODE_HISTORY_BADGE_CLASSES.PROVIDER_DISSOLVE
    default: return NODE_HISTORY_BADGE_CLASSES.default
  }
}

function newestHistoryPayout(history: MasternodeHistoryDto | null): MasternodeHistoryDto['payouts'][number] | null {
  if (history == null || history.payouts.length === 0) return null
  return [...history.payouts].sort((a, b) => b.blockHeight - a.blockHeight || b.time - a.time)[0] ?? null
}

export function resolveLastPayout(
  node: Pick<MasternodeDto, 'lastPaidTime' | 'lastPaidBlock'>,
  history: MasternodeHistoryDto | null,
): ResolvedLastPayout {
  const newest = newestHistoryPayout(history)
  const hasNodeBlock = node.lastPaidBlock != null && Number.isFinite(node.lastPaidBlock) && node.lastPaidBlock > 0
  const hasNodeTime = node.lastPaidTime != null && Number.isFinite(node.lastPaidTime) && node.lastPaidTime > 0
  if (hasNodeBlock || hasNodeTime) {
    const canBackfillTime = !hasNodeBlock || newest?.blockHeight === node.lastPaidBlock
    const canBackfillBlock = !hasNodeTime || newest?.time === node.lastPaidTime
    const historyTime = canBackfillTime && newest != null && Number.isFinite(newest.time) && newest.time > 0
      ? newest.time
      : null
    const historyBlock = canBackfillBlock && newest != null && Number.isFinite(newest.blockHeight) && newest.blockHeight > 0
      ? newest.blockHeight
      : null
    return {
      time: hasNodeTime ? node.lastPaidTime : historyTime,
      blockHeight: hasNodeBlock ? node.lastPaidBlock : historyBlock,
      source: 'node',
    }
  }
  if (newest != null) {
    return {
      time: Number.isFinite(newest.time) && newest.time > 0 ? newest.time : null,
      blockHeight: Number.isFinite(newest.blockHeight) && newest.blockHeight > 0 ? newest.blockHeight : null,
      source: 'history',
    }
  }
  return { time: null, blockHeight: null, source: 'none' }
}

function utcDayKey(timeSec: number): string {
  const date = new Date(timeSec * UNIX_SECOND_MS)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatUtcChartDate(date: Date, includeYear = false): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
}

export function periodStartUtcSec(period: NodeHistoryPeriod, nowMs: number): NodeHistoryWindow | null {
  const days = NODE_HISTORY_PERIOD_DAYS[period]
  if (days == null) return null
  const nowDate = new Date(nowMs)
  const todayUtcMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())
  const todaySec = Math.floor(todayUtcMs / UNIX_SECOND_MS)
  return {
    days,
    startSec: todaySec - (days - 1) * SECONDS_PER_DAY,
    todaySec,
  }
}

export function filterHistoryByPeriod(
  history: MasternodeHistoryDto | null,
  period: NodeHistoryPeriod,
  nowMs: number,
): MasternodeHistoryDto | null {
  if (history === null) return null
  const window = periodStartUtcSec(period, nowMs)
  if (window === null) return history
  return {
    proTxHash: history.proTxHash,
    payouts: history.payouts.filter(payout => payout.time >= window.startSec),
    providerTransactions: history.providerTransactions.filter(tx => tx.time >= window.startSec),
  }
}

export function nodeCollateralBasisDuffs(
  node: Pick<MasternodeDto, 'type' | 'isShared' | 'shares'>,
  walletAddresses?: ReadonlySet<string>,
): bigint {
  if (isSharedNode(node)) {
    const summary = calculateShareSummary(node.shares, walletAddresses)
    if (summary != null && summary.ownedDuffs > 0n) return summary.ownedDuffs
    if (summary != null && summary.totalDuffs > 0n) return summary.totalDuffs
  }
  if (node.type === EVO_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Evo
  if (node.type === REGULAR_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Regular
  return 0n
}

export function buildZeroBasedChartScale(maxValue: bigint): NodeChartScale {
  if (maxValue <= 0n) {
    return { min: 0n, max: DUFFS_PER_DASH, ticks: [DUFFS_PER_DASH, DUFFS_PER_DASH / 2n, 0n] }
  }
  const target = (maxValue + 3n) / 4n
  const magnitude = 10n ** BigInt(Math.max(0, target.toString().length - 1))
  const step = [1n, 2n, 5n, 10n].map(value => value * magnitude).find(value => value >= target) ?? magnitude
  const max = ((maxValue + step - 1n) / step) * step
  const ticks: bigint[] = []
  for (let tick = max; tick >= 0n; tick -= step) {
    ticks.push(tick)
    if (tick === 0n) break
  }
  if (ticks.at(-1) !== 0n) ticks.push(0n)
  return { min: 0n, max, ticks }
}

function sortPayoutsAscending(payouts: MasternodeHistoryDto['payouts']): NodePayoutDatum[] {
  return [...payouts]
    .sort((a, b) => a.blockHeight - b.blockHeight || a.time - b.time || a.txid.localeCompare(b.txid))
    .map(payout => ({
      txid: payout.txid,
      blockHeight: payout.blockHeight,
      time: payout.time,
      amountDuffs: payout.amountDuffs,
      date: new Date(payout.time * UNIX_SECOND_MS),
      count: 1,
    }))
}

export function buildPayoutChartData(
  payouts: MasternodeHistoryDto['payouts'],
  options?: NodeChartRangeOptions,
): NodePayoutChartData {
  const ordered = sortPayoutsAscending(payouts)
  if (ordered.length === 0) {
    return { points: [], maxDuffs: 0n, totalDuffs: 0n, averageDuffs: 0n, ticks: [0n] }
  }
  let totalDuffs = 0n
  for (const point of ordered) {
    totalDuffs += point.amountDuffs
  }

  const window = options?.period != null && options.nowMs != null
    ? periodStartUtcSec(options.period, options.nowMs)
    : null

  let points: NodePayoutDatum[]
  if (window !== null) {
    const dayMap = new Map<string, NodePayoutDatum>()
    for (let i = 0; i < window.days; i++) {
      const daySec = window.startSec + i * SECONDS_PER_DAY
      dayMap.set(utcDayKey(daySec), {
        txid: '',
        blockHeight: 0,
        time: daySec,
        amountDuffs: 0n,
        date: new Date(daySec * UNIX_SECOND_MS),
        count: 0,
      })
    }
    for (const payout of ordered) {
      const bucket = dayMap.get(utcDayKey(payout.time))
      if (!bucket) continue
      bucket.amountDuffs += payout.amountDuffs
      bucket.count = (bucket.count ?? 0) + 1
      bucket.txid = payout.txid
      bucket.blockHeight = payout.blockHeight
      bucket.time = payout.time
      bucket.date = payout.date
    }
    points = [...dayMap.values()]
  } else {
    points = ordered
  }

  let maxDuffs = 0n
  for (const point of points) {
    if (point.amountDuffs > maxDuffs) maxDuffs = point.amountDuffs
  }
  const scale = buildZeroBasedChartScale(maxDuffs)
  return {
    points,
    maxDuffs: scale.max,
    totalDuffs,
    averageDuffs: totalDuffs / BigInt(ordered.length),
    ticks: scale.ticks,
  }
}

function calculateYieldPercent(amountDuffs: bigint, collateralDuffs: bigint): number {
  if (collateralDuffs <= 0n) return 0
  return Number((amountDuffs * 100_000_000n) / collateralDuffs) / 1_000_000
}

export function buildCumulativeYieldData(
  payouts: MasternodeHistoryDto['payouts'],
  collateralDuffs: bigint,
  options?: NodeChartRangeOptions,
): NodeCumulativeYieldData {
  const ordered = sortPayoutsAscending(payouts)
  if (ordered.length === 0) {
    return {
      points: [],
      minDuffs: 0n,
      maxDuffs: 0n,
      totalDuffs: 0n,
      totalYieldPercent: 0,
      collateralDuffs,
      ticks: [0n],
    }
  }

  const window = options?.period != null && options.nowMs != null
    ? periodStartUtcSec(options.period, options.nowMs)
    : null

  let cumulativeDuffs = 0n
  let points: NodeCumulativeYieldDatum[]
  if (window !== null) {
    const byDay = new Map<string, { amountDuffs: bigint; count: number; last: NodePayoutDatum }>()
    for (const payout of ordered) {
      const key = utcDayKey(payout.time)
      const existing = byDay.get(key)
      if (existing) {
        existing.amountDuffs += payout.amountDuffs
        existing.count += 1
        existing.last = payout
      } else {
        byDay.set(key, { amountDuffs: payout.amountDuffs, count: 1, last: payout })
      }
    }
    points = []
    for (let i = 0; i < window.days; i++) {
      const daySec = window.startSec + i * SECONDS_PER_DAY
      const entry = byDay.get(utcDayKey(daySec))
      if (entry) {
        cumulativeDuffs += entry.amountDuffs
        points.push({
          ...entry.last,
          amountDuffs: entry.amountDuffs,
          count: entry.count,
          cumulativeDuffs,
          yieldPercent: calculateYieldPercent(cumulativeDuffs, collateralDuffs),
        })
      } else {
        points.push({
          txid: '',
          blockHeight: 0,
          time: daySec,
          amountDuffs: 0n,
          date: new Date(daySec * UNIX_SECOND_MS),
          count: 0,
          cumulativeDuffs,
          yieldPercent: calculateYieldPercent(cumulativeDuffs, collateralDuffs),
        })
      }
    }
  } else {
    points = ordered.map((point) => {
      cumulativeDuffs += point.amountDuffs
      return {
        ...point,
        cumulativeDuffs,
        yieldPercent: calculateYieldPercent(cumulativeDuffs, collateralDuffs),
      }
    })
  }

  const scale = buildZeroBasedChartScale(cumulativeDuffs)
  return {
    points,
    minDuffs: scale.min,
    maxDuffs: scale.max,
    totalDuffs: cumulativeDuffs,
    totalYieldPercent: calculateYieldPercent(cumulativeDuffs, collateralDuffs),
    collateralDuffs,
    ticks: scale.ticks,
  }
}

export function combineNodeHistoryItems(history: MasternodeHistoryDto | null): NodeHistoryItem[] {
  if (history === null) return []
  const payouts: NodeHistoryItem[] = history.payouts.map(payout => ({
    kind: 'payout',
    txid: payout.txid,
    blockHeight: payout.blockHeight,
    time: payout.time,
    amountDuffs: payout.amountDuffs,
    badgeLabel: NODE_HISTORY_COPY.payoutBadge,
  }))
  const lifecycle: NodeHistoryItem[] = history.providerTransactions.map(tx => ({
    kind: 'lifecycle',
    txid: tx.txid,
    blockHeight: tx.blockHeight,
    time: tx.time,
    type: tx.type,
    badgeLabel: providerTxTypeLabel(tx.type),
  }))
  return [...payouts, ...lifecycle].sort((a, b) => (
    b.blockHeight - a.blockHeight
    || b.time - a.time
    || a.kind.localeCompare(b.kind)
    || a.txid.localeCompare(b.txid)
  ))
}

export function filterNodeHistoryItems(items: NodeHistoryItem[], filter: NodeHistoryFilter): NodeHistoryItem[] {
  if (filter === 'all') return items
  if (filter === 'payouts') return items.filter(item => item.kind === 'payout')
  return items.filter(item => item.kind === 'lifecycle')
}

export function nodeHistoryFilterCounts(items: NodeHistoryItem[]): Record<NodeHistoryFilter, number> {
  let payouts = 0
  let lifecycle = 0
  for (const item of items) {
    if (item.kind === 'payout') payouts++
    else lifecycle++
  }
  return { all: items.length, payouts, lifecycle }
}

export function nodeHistoryFilterOptions(items: NodeHistoryItem[]): SegmentOption<NodeHistoryFilter>[] {
  const counts = nodeHistoryFilterCounts(items)
  return NODE_HISTORY_FILTERS.map(value => ({
    value,
    label: `${NODE_HISTORY_FILTER_LABELS[value]} (${counts[value]})`,
  }))
}

export function sumPayoutsDuffs(history: MasternodeHistoryDto | null): bigint {
  if (history === null) return 0n
  let total = 0n
  for (const payout of history.payouts) {
    total += payout.amountDuffs
  }
  return total
}

export function tierApyPercent(
  node: Pick<MasternodeDto, 'type'>,
  stats: MasternodeStatsDto | null,
): number | null {
  if (stats === null) return null
  if (node.type === EVO_MASTERNODE_TYPE) return stats.evoApyPercent
  if (node.type === REGULAR_MASTERNODE_TYPE) return stats.regularApyPercent
  return null
}

export function formatApyPercent(apy: number | null): string {
  if (apy == null || !Number.isFinite(apy)) return '—'
  return `${apy.toFixed(2)}%`
}

export function formatYieldPercent(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return '0%'
  if (percent < 0.01) return '<0.01%'
  return `${percent.toFixed(2)}%`
}

export function formatPayoutCadence(seconds: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null
  if (seconds >= SECONDS_PER_DAY) return `~${(seconds / SECONDS_PER_DAY).toFixed(1)} days`
  if (seconds >= SECONDS_PER_HOUR) return `~${(seconds / SECONDS_PER_HOUR).toFixed(1)} hrs`
  return `~${Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE))} min`
}

export function importedKeysForRole(
  matchedKeys: ImportedMasternodeKeyDto[],
  role: MasternodeKeyRole,
): ImportedMasternodeKeyDto[] {
  return matchedKeys.filter(key => key.role === role)
}

export function inlineRemoveKeyTooltip(role: MasternodeKeyRole): string {
  return NODE_INLINE_REMOVE_COPY.tooltipTemplate.replace('{role}', role)
}

export function chartPointRatio(value: bigint, max: bigint): number {
  if (max <= 0n || value <= 0n) return 0
  return Math.min(1, Number((value * 1_000_000n) / max) / 1_000_000)
}
