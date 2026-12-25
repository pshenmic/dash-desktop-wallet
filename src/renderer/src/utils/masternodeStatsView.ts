import type { MasternodeDto, MasternodeStatsDto } from '@renderer/api/types'
import { MASTERNODE_META_SEPARATOR, REMOVE_IMPORTED_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import { EVO_MASTERNODE_TYPE, REGULAR_MASTERNODE_TYPE, UNIX_SECOND_MS } from '@renderer/constants/masternodes'
import {
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
} from '@renderer/constants/masternodeStats'
import type { ActiveNetworkTooltipRow, MasternodeWalletSummary } from '@renderer/types/MasternodeStats'
import {
  calculateTabStakeDuffs,
  formatBlockHeight,
  isActiveMasternode,
  isBannedMasternode,
  sharedMasternodes,
  soloMasternodes,
} from './masternodeNodes'
import { formatAgo } from './timeLeft'

export function formatApyPercent(apy: number | null | undefined): string {
  if (apy == null || !Number.isFinite(apy) || apy < 0) return MASTERNODE_STATS_PLACEHOLDER
  return `${apy.toFixed(2)}%`
}

export function formatPayoutIntervalDays(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return MASTERNODE_STATS_PLACEHOLDER
  if (seconds < SECONDS_PER_DAY) {
    return `~${Math.max(1, Math.round(seconds / SECONDS_PER_HOUR))}${MASTERNODE_STATS_OVERVIEW_COPY.hoursSuffix}`
  }
  return `~${(seconds / SECONDS_PER_DAY).toFixed(1)} ${MASTERNODE_STATS_OVERVIEW_COPY.daysSuffix}`
}

export function formatPayoutCadenceSubtitle(
  payoutIntervalSeconds: number | null | undefined,
  payoutIntervalBlocks: number | null | undefined,
): string {
  const parts: string[] = []
  const interval = formatPayoutIntervalDays(payoutIntervalSeconds)
  if (interval !== MASTERNODE_STATS_PLACEHOLDER) parts.push(interval)
  if (payoutIntervalBlocks != null && Number.isFinite(payoutIntervalBlocks) && payoutIntervalBlocks > 0) {
    parts.push(`${Math.round(payoutIntervalBlocks).toLocaleString('en-US')} ${MASTERNODE_STATS_OVERVIEW_COPY.blocksSuffix}`)
  }
  return parts.length > 0 ? parts.join(MASTERNODE_META_SEPARATOR) : MASTERNODE_STATS_PLACEHOLDER
}

export function formatCompactCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return MASTERNODE_STATS_PLACEHOLDER
  return value.toLocaleString('en-US')
}

export function formatNetworkApySummary(stats: MasternodeStatsDto | null): string {
  if (stats === null) return MASTERNODE_STATS_PLACEHOLDER
  const mn = `${MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort} ${formatApyPercent(stats.regularApyPercent)}`
  const evo = `${MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort} ${formatApyPercent(stats.evoApyPercent)}`
  return `${mn}${MASTERNODE_META_SEPARATOR}${evo}`
}

export function formatNetworkNodesSubtitle(stats: MasternodeStatsDto | null): string {
  if (stats === null) return MASTERNODE_STATS_PLACEHOLDER
  return [
    `${formatCompactCount(stats.regular)} ${MASTERNODE_STATS_OVERVIEW_COPY.regularNodesLabel}`,
    `${formatCompactCount(stats.evo)} ${MASTERNODE_STATS_OVERVIEW_COPY.evoNodesLabel}`,
    `${formatCompactCount(stats.banned)} ${MASTERNODE_STATS_OVERVIEW_COPY.bannedSuffix}`,
  ].join(MASTERNODE_META_SEPARATOR)
}

export function formatActiveNetworkCounts(stats: MasternodeStatsDto | null): string {
  if (stats === null) return MASTERNODE_STATS_PLACEHOLDER
  return `${formatCompactCount(stats.enabled)} / ${formatCompactCount(stats.total)}`
}

export function formatActiveNetworkBreakdown(stats: MasternodeStatsDto | null): string | null {
  if (stats === null) return null
  return `${formatCompactCount(stats.regular)} ${MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort}${MASTERNODE_META_SEPARATOR}${formatCompactCount(stats.evo)} ${MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort}`
}

export function buildActiveNetworkTooltipRows(stats: MasternodeStatsDto | null): ActiveNetworkTooltipRow[] {
  if (stats === null) return []
  return [
    { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipEnabledLabel, value: formatCompactCount(stats.enabled), tone: 'active' },
    { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipBannedLabel, value: formatCompactCount(stats.banned), tone: 'banned' },
    { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipTotalLabel, value: formatCompactCount(stats.total), tone: 'total', dividerBefore: true },
    { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipRegularLabel, value: formatCompactCount(stats.regular), tone: 'muted' },
    { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipEvoLabel, value: formatCompactCount(stats.evo), tone: 'muted' },
  ]
}

export function resolveOverviewHeroNodeType(nodes: ReadonlyArray<Pick<MasternodeDto, 'type'>>): 'Regular' | 'Evo' {
  return nodes.some(node => node.type === EVO_MASTERNODE_TYPE) ? EVO_MASTERNODE_TYPE : REGULAR_MASTERNODE_TYPE
}

export function formatLastRewardSubtitle(stats: MasternodeStatsDto | null, now: number): string {
  if (stats === null) return MASTERNODE_STATS_PLACEHOLDER
  if (stats.walletRewardCount <= 0) return MASTERNODE_STATS_OVERVIEW_COPY.noPayoutsYet
  const countWord = stats.walletRewardCount === 1
    ? MASTERNODE_STATS_OVERVIEW_COPY.payoutOne
    : MASTERNODE_STATS_OVERVIEW_COPY.payoutMany
  const parts = [`${stats.walletRewardCount.toLocaleString('en-US')} ${countWord}`]
  if (stats.walletLastRewardTime != null && Number.isFinite(stats.walletLastRewardTime) && stats.walletLastRewardTime > 0) {
    parts.push(formatAgo(stats.walletLastRewardTime * UNIX_SECOND_MS, now))
  } else if (stats.walletLastRewardBlock != null && Number.isFinite(stats.walletLastRewardBlock) && stats.walletLastRewardBlock > 0) {
    parts.push(formatBlockHeight(stats.walletLastRewardBlock))
  }
  return parts.join(MASTERNODE_META_SEPARATOR)
}

export function isWatchOnlyNode(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  if (node.importedSigningRoles.length > 0) return false
  if (node.ownerKeyIndex != null || node.votingKeyIndex != null || node.operatorKeyIndex != null) return false
  if (node.collateralAddress != null && (walletAddresses?.has(node.collateralAddress) ?? false)) return false
  if (node.ownerAddress != null && (walletAddresses?.has(node.ownerAddress) ?? false)) return false
  if (node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false)) return false
  if (node.shares?.some(share => share.keyIndex != null || (share.imported && share.canSign) || (walletAddresses?.has(share.ownerAddress) ?? false))) {
    return false
  }
  return node.importedRoles.length > 0 || (node.shares?.some(share => share.imported && !share.canSign) ?? false)
}

export function summarizeWalletMasternodes(
  nodes: MasternodeDto[],
  walletAddresses?: ReadonlySet<string>,
): MasternodeWalletSummary {
  const soloNodes = soloMasternodes(nodes)
  const sharedNodes = sharedMasternodes(nodes)
  const soloStakeDuffs = calculateTabStakeDuffs(soloNodes, false, walletAddresses)
  const sharedStakeDuffs = calculateTabStakeDuffs(sharedNodes, true, walletAddresses)
  let activeCount = 0
  let bannedCount = 0
  let watchOnlyCount = 0
  for (const node of nodes) {
    if (isActiveMasternode(node)) activeCount++
    if (isBannedMasternode(node)) bannedCount++
    if (isWatchOnlyNode(node, walletAddresses)) watchOnlyCount++
  }
  return {
    soloCount: soloNodes.length,
    sharedCount: sharedNodes.length,
    totalCount: nodes.length,
    activeCount,
    bannedCount,
    watchOnlyCount,
    soloStakeDuffs,
    sharedStakeDuffs,
    totalStakeDuffs: soloStakeDuffs + sharedStakeDuffs,
  }
}

export function formatWalletNodeCountsSubtitle(summary: MasternodeWalletSummary): string {
  if (summary.totalCount === 0) return MASTERNODE_STATS_OVERVIEW_COPY.noNodesLinked
  return [
    `${summary.activeCount} Active`,
    `${summary.bannedCount} ${MASTERNODE_STATS_OVERVIEW_COPY.bannedSuffix}`,
    `${summary.watchOnlyCount} ${MASTERNODE_STATS_OVERVIEW_COPY.watchOnlySuffix}`,
  ].join(MASTERNODE_META_SEPARATOR)
}

export function formatDashboardNodeCountsSubtitle(summary: MasternodeWalletSummary): string {
  return [
    `${summary.activeCount} Active`,
    `${summary.bannedCount} ${MASTERNODE_STATS_OVERVIEW_COPY.bannedSuffix}`,
    `${summary.sharedCount} ${MASTERNODE_STATS_OVERVIEW_COPY.sharedSuffix}`,
  ].join(MASTERNODE_META_SEPARATOR)
}

export function removeImportedKeysMenuLabel(importedRolesCount: number): string {
  return importedRolesCount > 1
    ? REMOVE_IMPORTED_KEYS_COPY.triggerPlural
    : REMOVE_IMPORTED_KEYS_COPY.triggerSingle
}
