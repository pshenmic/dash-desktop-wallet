import type {
  MasternodeDto,
  MasternodeHistoryDto,
  MasternodeStatsDto,
  OwnedMasternodeShareDto,
  Transaction,
} from '@renderer/api/types'
import { DASH_UNIT, DUFFS_PER_DASH } from '@renderer/constants/balance'
import { MASTERNODE_META_SEPARATOR, REMOVE_IMPORTED_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  ENABLED_MASTERNODE_STATUS,
  EVO_MASTERNODE_TYPE,
  MASTERNODE_COLLATERAL_DUFFS,
  REGISTERING_MASTERNODE_STATUS,
  REGULAR_MASTERNODE_TYPE,
  UNIX_SECOND_MS,
} from '@renderer/constants/masternodes'
import {
  DASH_DEFAULT_BLOCK_TIME_SECONDS,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  MAX_PORTFOLIO_CHART_BARS,
  MIN_VISIBLE_YIELD_BAR_PERCENT,
  MONTHS_PER_YEAR,
  PORTFOLIO_INSIGHTS_COPY,
  PORTFOLIO_REWARDS_PERIOD_DAYS,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  YIELD_BUCKET_DEFINITIONS,
} from '@renderer/constants/masternodeStats'
import { DAY_MS } from '@renderer/constants/timeLeft'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import type {
  ActiveNetworkTooltipRow,
  ComputeNextPayoutOptions,
  MasternodeNextPayout,
  MasternodePortfolioProjection,
  MasternodesViewFlags,
  MasternodesViewFlagsInput,
  MasternodeWalletSummary,
  MasternodeYieldBucket,
  MasternodeYieldBucketKey,
  NodeStakeBreakdown,
  PortfolioHoldingTenure,
  PortfolioRewardAttribution,
  PortfolioRewardPoint,
  PortfolioRewardsChartData,
  PortfolioRewardsPeriod,
  PortfolioYieldMix,
  ResolveTenureInput,
  RewardSourceTransaction,
  TopPortfolioNode,
} from '@renderer/types/MasternodeStats'
import { dashToDuffs } from './balance'
import {
  formatBlockHeight,
  isActiveMasternode,
  isBannedMasternode,
  isSharedNode,
  nodeCardTitle,
  nodeCustomLabel,
  sharedMasternodes,
  soloMasternodes,
  splitServiceDisplay,
} from './masternodeNodes'
import { enumParam } from './searchParams'
import { formatAgo } from './timeLeft'

function soloCollateralDuffs(type: string): bigint {
  if (type === EVO_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Evo
  if (type === REGULAR_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Regular
  return 0n
}

export function tierApyForNodeType(type: string, stats: MasternodeStatsDto | null): number | null {
  if (stats === null) return null
  const apy = type === EVO_MASTERNODE_TYPE
    ? stats.evoApyPercent
    : type === REGULAR_MASTERNODE_TYPE
      ? stats.regularApyPercent
      : null
  return apy != null && Number.isFinite(apy) && apy >= 0 ? apy : null
}

export function annualProjectedDuffs(activeStakeDuffs: bigint, apyPercent: number | null): bigint {
  if (activeStakeDuffs <= 0n || apyPercent == null || !Number.isFinite(apyPercent) || apyPercent <= 0) {
    return 0n
  }
  const microPercent = BigInt(Math.round(apyPercent * 1_000_000))
  return (activeStakeDuffs * microPercent + 50_000_000n) / 100_000_000n
}

export function formatApyPercent(apy: number | null | undefined): string {
  if (apy == null || !Number.isFinite(apy) || apy < 0) return MASTERNODE_STATS_PLACEHOLDER
  return `${apy.toFixed(2)}%`
}

export function formatProjectedDashAmount(duffs: bigint, fractionDigits: 1 | 2): string {
  if (duffs <= 0n) return `0 ${DASH_UNIT}`
  const dashValue = Number(duffs) / Number(DUFFS_PER_DASH)
  if (dashValue < 0.01) return `<0.01 ${DASH_UNIT}`
  const digits = fractionDigits === 1 && dashValue < 1 ? 2 : fractionDigits
  const formatted = dashValue.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return `~${formatted} ${DASH_UNIT}`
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

export function formatNextCycleSubtitle(
  payoutIntervalSeconds: number | null | undefined,
  payoutIntervalBlocks?: number | null,
): string {
  const interval = formatPayoutIntervalDays(payoutIntervalSeconds)
  const parts: string[] = []
  if (interval !== MASTERNODE_STATS_PLACEHOLDER) {
    parts.push(`${MASTERNODE_STATS_OVERVIEW_COPY.nextCyclePrefix} ${interval}`)
  }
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

export function isRealOwnedShare(
  share: OwnedMasternodeShareDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  return share.keyIndex != null
    || (share.imported && share.canSign)
    || (walletAddresses?.has(share.ownerAddress) ?? false)
}

export function isTrackedWatchOnlyShare(
  share: OwnedMasternodeShareDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  return !isRealOwnedShare(share, walletAddresses) && share.imported && !share.canSign
}

export function isWatchOnlyNode(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  if (node.importedSigningRoles.length > 0) return false
  if (node.ownerKeyIndex != null || node.votingKeyIndex != null || node.operatorKeyIndex != null) return false
  if (node.collateralAddress != null && (walletAddresses?.has(node.collateralAddress) ?? false)) return false
  if (node.ownerAddress != null && (walletAddresses?.has(node.ownerAddress) ?? false)) return false
  if (node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false)) return false
  if (node.shares?.some(share => isRealOwnedShare(share, walletAddresses))) {
    return false
  }
  return node.importedRoles.length > 0 || (node.shares?.some(share => share.imported && !share.canSign) ?? false)
}

export function isRealOwnedSoloNode(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  if (isSharedNode(node)) return false
  if (node.ownerKeyIndex != null || node.importedSigningRoles.includes('owner')) return true
  if (node.collateralAddress != null && (walletAddresses?.has(node.collateralAddress) ?? false)) return true
  if (node.ownerAddress != null && (walletAddresses?.has(node.ownerAddress) ?? false)) return true
  return node.importedRoles.length === 0
    && node.ownerKeyIndex == null
    && node.votingKeyIndex == null
    && node.operatorKeyIndex == null
}

export function resolveNodeStakeBreakdown(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
  useTrackedFallback = false,
): NodeStakeBreakdown {
  if (isSharedNode(node)) {
    let realDuffs = 0n
    let trackedDuffs = 0n
    let totalSharesDuffs = 0n
    let hasImportedShare = false
    for (const share of node.shares ?? []) {
      totalSharesDuffs += share.amountDuffs
      if (share.imported) hasImportedShare = true
      if (isRealOwnedShare(share, walletAddresses)) realDuffs += share.amountDuffs
      else if (isTrackedWatchOnlyShare(share, walletAddresses)) trackedDuffs += share.amountDuffs
    }
    if (realDuffs === 0n && trackedDuffs === 0n && !hasImportedShare && isWatchOnlyNode(node, walletAddresses)) {
      trackedDuffs = totalSharesDuffs > 0n ? totalSharesDuffs : soloCollateralDuffs(node.type)
    }
    return {
      realDuffs,
      trackedDuffs,
      effectiveDuffs: useTrackedFallback ? trackedDuffs : realDuffs,
    }
  }

  const collateral = soloCollateralDuffs(node.type)
  const realDuffs = isRealOwnedSoloNode(node, walletAddresses) ? collateral : 0n
  const trackedDuffs = realDuffs === 0n && isWatchOnlyNode(node, walletAddresses) ? collateral : 0n
  return {
    realDuffs,
    trackedDuffs,
    effectiveDuffs: useTrackedFallback ? trackedDuffs : realDuffs,
  }
}

export function summarizeWalletMasternodes(
  nodes: MasternodeDto[],
  walletAddresses?: ReadonlySet<string>,
): MasternodeWalletSummary {
  const soloNodes = soloMasternodes(nodes)
  const sharedNodes = sharedMasternodes(nodes)
  let soloStakeDuffs = 0n
  let sharedStakeDuffs = 0n
  let trackedSoloStakeDuffs = 0n
  let trackedSharedStakeDuffs = 0n
  let activeRealStakeDuffs = 0n
  let activeTrackedStakeDuffs = 0n
  let activeCount = 0
  let bannedCount = 0
  let watchOnlyCount = 0

  for (const node of nodes) {
    const active = isActiveMasternode(node)
    if (active) activeCount++
    if (isBannedMasternode(node)) bannedCount++
    if (isWatchOnlyNode(node, walletAddresses)) watchOnlyCount++

    const stake = resolveNodeStakeBreakdown(node, walletAddresses, false)
    if (isSharedNode(node)) {
      sharedStakeDuffs += stake.realDuffs
      trackedSharedStakeDuffs += stake.trackedDuffs
    } else {
      soloStakeDuffs += stake.realDuffs
      trackedSoloStakeDuffs += stake.trackedDuffs
    }
    if (active) {
      activeRealStakeDuffs += stake.realDuffs
      activeTrackedStakeDuffs += stake.trackedDuffs
    }
  }

  const totalStakeDuffs = soloStakeDuffs + sharedStakeDuffs
  const trackedStakeDuffs = trackedSoloStakeDuffs + trackedSharedStakeDuffs
  const isWatchOnlyPortfolio = totalStakeDuffs === 0n && trackedStakeDuffs > 0n

  return {
    soloCount: soloNodes.length,
    sharedCount: sharedNodes.length,
    totalCount: nodes.length,
    activeCount,
    bannedCount,
    watchOnlyCount,
    soloStakeDuffs,
    sharedStakeDuffs,
    totalStakeDuffs,
    trackedSoloStakeDuffs,
    trackedSharedStakeDuffs,
    trackedStakeDuffs,
    effectiveSoloStakeDuffs: isWatchOnlyPortfolio ? trackedSoloStakeDuffs : soloStakeDuffs,
    effectiveSharedStakeDuffs: isWatchOnlyPortfolio ? trackedSharedStakeDuffs : sharedStakeDuffs,
    effectiveStakeDuffs: isWatchOnlyPortfolio ? trackedStakeDuffs : totalStakeDuffs,
    activeEffectiveStakeDuffs: isWatchOnlyPortfolio ? activeTrackedStakeDuffs : activeRealStakeDuffs,
    isWatchOnlyPortfolio,
  }
}

export function buildPortfolioYieldMix(
  nodes: ReadonlyArray<MasternodeDto>,
  stats: MasternodeStatsDto | null,
  walletAddresses?: ReadonlySet<string>,
): PortfolioYieldMix {
  const summary = summarizeWalletMasternodes([...nodes], walletAddresses)
  const useTracked = summary.isWatchOnlyPortfolio

  const acc = new Map<MasternodeYieldBucketKey, {
    nodeCount: number
    activeNodeCount: number
    stakeDuffs: bigint
    activeStakeDuffs: bigint
  }>()
  for (const def of YIELD_BUCKET_DEFINITIONS) {
    acc.set(def.key, { nodeCount: 0, activeNodeCount: 0, stakeDuffs: 0n, activeStakeDuffs: 0n })
  }

  for (const node of nodes) {
    if (node.type !== REGULAR_MASTERNODE_TYPE && node.type !== EVO_MASTERNODE_TYPE) continue
    const stake = resolveNodeStakeBreakdown(node, walletAddresses, useTracked)
    if (stake.effectiveDuffs <= 0n) continue
    const shared = isSharedNode(node)
    const key: MasternodeYieldBucketKey = shared
      ? (node.type === EVO_MASTERNODE_TYPE ? 'shared-evo' : 'shared-regular')
      : (node.type === EVO_MASTERNODE_TYPE ? 'solo-evo' : 'solo-regular')
    const current = acc.get(key)!
    current.nodeCount++
    current.stakeDuffs += stake.effectiveDuffs
    if (isActiveMasternode(node)) {
      current.activeNodeCount++
      current.activeStakeDuffs += stake.effectiveDuffs
    }
  }

  let totalStakeDuffs = 0n
  let totalProjectedYearlyDuffs = 0n
  const preliminary = YIELD_BUCKET_DEFINITIONS.map((def) => {
    const item = acc.get(def.key)!
    const apyPercent = tierApyForNodeType(def.nodeType, stats)
    const projectedYearlyDuffs = annualProjectedDuffs(item.activeStakeDuffs, apyPercent)
    totalStakeDuffs += item.stakeDuffs
    totalProjectedYearlyDuffs += projectedYearlyDuffs
    return { def, item, apyPercent, projectedYearlyDuffs }
  })

  const buckets: MasternodeYieldBucket[] = preliminary.map(({ def, item, apyPercent, projectedYearlyDuffs }) => {
    const yieldSharePercent = totalProjectedYearlyDuffs > 0n
      ? Number((projectedYearlyDuffs * 10_000n) / totalProjectedYearlyDuffs) / 100
      : 0
    const stakeSharePercent = totalStakeDuffs > 0n
      ? Number((item.stakeDuffs * 10_000n) / totalStakeDuffs) / 100
      : 0
    const rawBarPercent = totalProjectedYearlyDuffs > 0n ? yieldSharePercent : stakeSharePercent
    const barSharePercent = rawBarPercent > 0 ? Math.max(MIN_VISIBLE_YIELD_BAR_PERCENT, rawBarPercent) : 0
    return {
      key: def.key,
      label: def.label,
      targetTab: def.targetTab,
      nodeType: def.nodeType,
      isShared: def.isShared,
      nodeCount: item.nodeCount,
      activeNodeCount: item.activeNodeCount,
      stakeDuffs: item.stakeDuffs,
      activeStakeDuffs: item.activeStakeDuffs,
      apyPercent,
      projectedYearlyDuffs,
      yieldSharePercent,
      stakeSharePercent,
      barSharePercent,
      barClassName: def.barClassName,
      dotClassName: def.dotClassName,
    }
  })

  const visibleBuckets = buckets
    .filter(bucket => bucket.stakeDuffs > 0n)
    .sort((a, b) => {
      if (b.projectedYearlyDuffs !== a.projectedYearlyDuffs) {
        return b.projectedYearlyDuffs > a.projectedYearlyDuffs ? 1 : -1
      }
      if (b.stakeDuffs !== a.stakeDuffs) {
        return b.stakeDuffs > a.stakeDuffs ? 1 : -1
      }
      return 0
    })

  return {
    buckets,
    visibleBuckets,
    totalStakeDuffs,
    totalProjectedYearlyDuffs,
    isWatchOnlyPortfolio: useTracked,
  }
}

export function computePortfolioProjection(
  nodes: ReadonlyArray<MasternodeDto>,
  stats: MasternodeStatsDto | null,
  walletAddresses?: ReadonlySet<string>,
): MasternodePortfolioProjection {
  const yieldMix = buildPortfolioYieldMix(nodes, stats, walletAddresses)
  let activeStakeDuffs = 0n
  for (const bucket of yieldMix.buckets) {
    activeStakeDuffs += bucket.activeStakeDuffs
  }

  if (stats === null) {
    return {
      activeStakeDuffs,
      monthlyDuffs: 0n,
      yearlyDuffs: 0n,
      blendedApyPercent: null,
      monthlyDashLabel: MASTERNODE_STATS_PLACEHOLDER,
      monthlyWithUnitLabel: MASTERNODE_STATS_PLACEHOLDER,
      yearlyDashLabel: MASTERNODE_STATS_PLACEHOLDER,
      yearlyWithUnitLabel: MASTERNODE_STATS_PLACEHOLDER,
      apyLabel: `${MASTERNODE_STATS_PLACEHOLDER} ${MASTERNODE_STATS_OVERVIEW_COPY.apySuffix}`,
      yearlyWithApyLabel: MASTERNODE_STATS_OVERVIEW_COPY.syncingNetworkApy,
      compactYearlyWithApyLabel: MASTERNODE_STATS_PLACEHOLDER,
    }
  }

  const hasAnyTierApy = stats.regularApyPercent != null || stats.evoApyPercent != null
  const yearlyDuffs = yieldMix.totalProjectedYearlyDuffs
  const monthlyDuffs = (yearlyDuffs + BigInt(MONTHS_PER_YEAR / 2)) / BigInt(MONTHS_PER_YEAR)
  const blendedApyPercent = !hasAnyTierApy
    ? null
    : activeStakeDuffs > 0n
      ? (Number(yearlyDuffs) / Number(activeStakeDuffs)) * 100
      : yieldMix.totalStakeDuffs > 0n
        ? 0
        : null

  const monthlyDashLabel = formatProjectedDashAmount(monthlyDuffs, 2)
  const yearlyDashLabel = formatProjectedDashAmount(yearlyDuffs, 1)
  const monthlyWithUnitLabel = `${monthlyDashLabel} ${MASTERNODE_STATS_OVERVIEW_COPY.projectedMonthlySuffix}`
  const yearlyWithUnitLabel = `${yearlyDashLabel} ${MASTERNODE_STATS_OVERVIEW_COPY.projectedYearlySuffix}`
  const compactYearly = `${yearlyDashLabel}${MASTERNODE_STATS_OVERVIEW_COPY.compactYearlySuffix}`
  const apyLabel = `${formatApyPercent(blendedApyPercent)} ${MASTERNODE_STATS_OVERVIEW_COPY.apySuffix}`

  return {
    activeStakeDuffs,
    monthlyDuffs,
    yearlyDuffs,
    blendedApyPercent,
    monthlyDashLabel,
    monthlyWithUnitLabel,
    yearlyDashLabel,
    yearlyWithUnitLabel,
    apyLabel,
    yearlyWithApyLabel: `${yearlyWithUnitLabel}${MASTERNODE_META_SEPARATOR}${apyLabel}`,
    compactYearlyWithApyLabel: `${compactYearly}${MASTERNODE_META_SEPARATOR}${apyLabel}`,
  }
}

export function formatNextPayoutCountdown(remainingSeconds: number): string {
  if (remainingSeconds < SECONDS_PER_MINUTE) return '<1m'
  if (remainingSeconds < SECONDS_PER_HOUR) {
    return `~${Math.floor(remainingSeconds / SECONDS_PER_MINUTE)}m`
  }
  if (remainingSeconds < SECONDS_PER_DAY) {
    const hours = Math.floor(remainingSeconds / SECONDS_PER_HOUR)
    const minutes = Math.floor((remainingSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
    return minutes > 0 ? `~${hours}h ${minutes}m` : `~${hours}h`
  }
  const days = Math.floor(remainingSeconds / SECONDS_PER_DAY)
  const hours = Math.floor((remainingSeconds % SECONDS_PER_DAY) / SECONDS_PER_HOUR)
  return hours > 0 ? `~${days}d ${hours}h` : `~${days}d`
}

function nextPayoutTargetLabel(
  node: MasternodeDto,
  labelsByAddress?: ReadonlyMap<string, string>,
  walletAddresses?: ReadonlySet<string>,
): string {
  const custom = nodeCustomLabel(node, labelsByAddress, walletAddresses)
  if (custom != null) return custom
  const service = splitServiceDisplay(node.serviceAddress)
  if (service.assigned && service.host !== '') return service.host
  return nodeCardTitle(node, labelsByAddress, walletAddresses)
}

function resolveNodeLastPaidSeconds(
  node: MasternodeDto,
  lastPaidByProTxHash?: ReadonlyMap<string, number>,
): number | null {
  const fromNode = node.lastPaidTime != null && Number.isFinite(node.lastPaidTime) && node.lastPaidTime > 0
    ? node.lastPaidTime
    : null
  const fromAttributed = lastPaidByProTxHash?.get(node.proTxHash) ?? null
  if (fromNode != null && fromAttributed != null) return Math.max(fromNode, fromAttributed)
  return fromNode ?? fromAttributed
}

export function computeNextPayout(
  nodes: ReadonlyArray<MasternodeDto>,
  stats: MasternodeStatsDto | null,
  nowMs: number,
  options: ComputeNextPayoutOptions = {},
): MasternodeNextPayout {
  if (stats === null) {
    return {
      kind: 'syncing',
      primary: MASTERNODE_STATS_PLACEHOLDER,
      secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutSyncing,
      targetProTxHash: null,
      estimatedNextTimeSec: null,
    }
  }

  const summary = summarizeWalletMasternodes([...nodes], options.walletAddresses)
  const stakedNodes = nodes.filter(
    node => resolveNodeStakeBreakdown(node, options.walletAddresses, summary.isWatchOnlyPortfolio).effectiveDuffs > 0n,
  )
  const candidateNodes = stakedNodes.length > 0 ? stakedNodes : nodes
  if (candidateNodes.length === 0) {
    return {
      kind: 'syncing',
      primary: MASTERNODE_STATS_PLACEHOLDER,
      secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutNoActiveStake,
      targetProTxHash: null,
      estimatedNextTimeSec: null,
    }
  }

  const intervalLabel = formatPayoutIntervalDays(stats.payoutIntervalSeconds)
  const cycleLabel = intervalLabel !== MASTERNODE_STATS_PLACEHOLDER
    ? `${intervalLabel} ${MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutCycleSuffix}`
    : null

  const enabledNodes = candidateNodes.filter(node => node.status === ENABLED_MASTERNODE_STATUS)
  if (enabledNodes.length > 0) {
    const intervalSec = stats.payoutIntervalSeconds
    if (intervalSec == null || !Number.isFinite(intervalSec) || intervalSec <= 0) {
      return {
        kind: 'syncing',
        primary: MASTERNODE_STATS_PLACEHOLDER,
        secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutQueueUnavailable,
        targetProTxHash: null,
        estimatedNextTimeSec: null,
      }
    }

    let earliestNode: MasternodeDto | null = null
    let earliestNextSec: number | null = null
    for (const node of enabledNodes) {
      const lastPaidSec = resolveNodeLastPaidSeconds(node, options.lastPaidByProTxHash)
      if (lastPaidSec == null || lastPaidSec <= 0) continue
      const estNextSec = lastPaidSec + intervalSec
      if (
        earliestNextSec === null
        || estNextSec < earliestNextSec
        || (estNextSec === earliestNextSec && node.proTxHash.localeCompare(earliestNode!.proTxHash) < 0)
      ) {
        earliestNextSec = estNextSec
        earliestNode = node
      }
    }

    if (earliestNode !== null && earliestNextSec !== null) {
      const nowSec = nowMs / UNIX_SECOND_MS
      const targetLabel = nextPayoutTargetLabel(earliestNode, options.labelsByAddress, options.walletAddresses)
      const secondary = [targetLabel, cycleLabel].filter(Boolean).join(MASTERNODE_META_SEPARATOR)
      if (earliestNextSec > nowSec) {
        return {
          kind: 'countdown',
          primary: formatNextPayoutCountdown(earliestNextSec - nowSec),
          secondary,
          targetProTxHash: earliestNode.proTxHash,
          estimatedNextTimeSec: earliestNextSec,
        }
      }
      return {
        kind: 'due-soon',
        primary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutDueSoon,
        secondary,
        targetProTxHash: earliestNode.proTxHash,
        estimatedNextTimeSec: earliestNextSec,
      }
    }

    return {
      kind: 'first-cycle',
      primary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutFirstCycle,
      secondary: cycleLabel ?? MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutQueueUnavailable,
      targetProTxHash: enabledNodes[0].proTxHash,
      estimatedNextTimeSec: null,
    }
  }

  const registeringNodes = candidateNodes.filter(node => node.status === REGISTERING_MASTERNODE_STATUS)
  if (registeringNodes.length > 0) {
    return {
      kind: 'after-confirmation',
      primary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutAfterConfirmation,
      secondary: cycleLabel ?? MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutSyncing,
      targetProTxHash: registeringNodes[0].proTxHash,
      estimatedNextTimeSec: null,
    }
  }

  const hasBanned = candidateNodes.some(isBannedMasternode)
  if (hasBanned) {
    return {
      kind: 'paused',
      primary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutPausedBan,
      secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutPausedBanSubtext,
      targetProTxHash: null,
      estimatedNextTimeSec: null,
    }
  }

  const hasDissolved = candidateNodes.some(
    node => node.status === DISSOLVED_MASTERNODE_STATUS || node.status === DISSOLVING_MASTERNODE_STATUS,
  )
  if (hasDissolved) {
    return {
      kind: 'paused',
      primary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutPausedDissolved,
      secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutPausedDissolvedSubtext,
      targetProTxHash: null,
      estimatedNextTimeSec: null,
    }
  }

  return {
    kind: 'syncing',
    primary: MASTERNODE_STATS_PLACEHOLDER,
    secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutSyncing,
    targetProTxHash: null,
    estimatedNextTimeSec: null,
  }
}

export function buildRewardChartScale(maxValue: bigint): { max: bigint; ticks: bigint[] } {
  if (maxValue <= 0n) {
    return { max: DUFFS_PER_DASH, ticks: [DUFFS_PER_DASH, DUFFS_PER_DASH / 2n, 0n] }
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
  return { max, ticks }
}

export function rewardChartPointRatio(value: bigint, max: bigint): number {
  if (max <= 0n || value <= 0n) return 0
  return Math.min(1, Number((value * 1_000_000n) / max) / 1_000_000)
}

function normalizeDate(raw: Date | string | number): Date | null {
  const date = raw instanceof Date ? raw : new Date(raw)
  const time = date.getTime()
  return Number.isFinite(time) && time > 0 ? date : null
}

function utcDayBucketKey(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function utcMonthBucketKey(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function isMasternodeRewardTransaction(tx: Pick<Transaction, 'type' | 'direction' | 'transferAmount'>): boolean {
  return tx.type === 'COINBASE' && tx.direction === 1 && tx.transferAmount > 0n
}

export function buildPortfolioRewardsChart(
  coreTransactions: ReadonlyArray<RewardSourceTransaction>,
  period: PortfolioRewardsPeriod,
  nowMs: number,
): PortfolioRewardsChartData {
  const days = PORTFOLIO_REWARDS_PERIOD_DAYS[period]
  const dayMs = SECONDS_PER_DAY * UNIX_SECOND_MS
  const nowDate = new Date(nowMs)
  const todayUtcMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())
  const startUtcMs = days != null ? todayUtcMs - (days - 1) * dayMs : null
  const endUtcMs = days != null ? Math.max(nowMs, todayUtcMs + dayMs - 1) : null

  const validRewards: Array<{ date: Date; amountDuffs: bigint }> = []
  let lifetimeCount = 0

  for (const tx of coreTransactions) {
    if (!isMasternodeRewardTransaction(tx)) continue
    lifetimeCount++
    const date = normalizeDate(tx.date)
    if (date === null) continue
    if (startUtcMs !== null && endUtcMs !== null && (date.getTime() < startUtcMs || date.getTime() > endUtcMs)) {
      continue
    }
    validRewards.push({ date, amountDuffs: tx.transferAmount })
  }

  if (validRewards.length === 0) {
    return {
      points: [],
      totalDuffs: 0n,
      totalCount: 0,
      lifetimeCount,
      averageDuffs: 0n,
      maxDuffs: 0n,
      ticks: [0n],
    }
  }

  validRewards.sort((a, b) => a.date.getTime() - b.date.getTime())

  const dayMap = new Map<string, PortfolioRewardPoint>()
  if (days != null && startUtcMs !== null) {
    for (let i = 0; i < days; i++) {
      const dayDate = new Date(startUtcMs + i * dayMs)
      const key = utcDayBucketKey(dayDate)
      dayMap.set(key, {
        key,
        kind: 'day',
        startDate: dayDate,
        endDate: dayDate,
        amountDuffs: 0n,
        count: 0,
      })
    }
  }

  let totalDuffs = 0n
  for (const reward of validRewards) {
    totalDuffs += reward.amountDuffs
    const key = utcDayBucketKey(reward.date)
    const existing = dayMap.get(key)
    if (existing) {
      existing.amountDuffs += reward.amountDuffs
      existing.count += 1
      if (reward.date > existing.endDate) existing.endDate = reward.date
    } else {
      dayMap.set(key, {
        key,
        kind: 'day',
        startDate: reward.date,
        endDate: reward.date,
        amountDuffs: reward.amountDuffs,
        count: 1,
      })
    }
  }

  let points = [...dayMap.values()]
  if (days == null && points.length > MAX_PORTFOLIO_CHART_BARS) {
    const monthMap = new Map<string, PortfolioRewardPoint>()
    for (const point of points) {
      const key = utcMonthBucketKey(point.startDate)
      const existing = monthMap.get(key)
      if (existing) {
        existing.amountDuffs += point.amountDuffs
        existing.count += point.count
        if (point.endDate > existing.endDate) existing.endDate = point.endDate
      } else {
        monthMap.set(key, {
          key,
          kind: 'month',
          startDate: point.startDate,
          endDate: point.endDate,
          amountDuffs: point.amountDuffs,
          count: point.count,
        })
      }
    }
    points = [...monthMap.values()]
  }

  let maxBucketDuffs = 0n
  for (const point of points) {
    if (point.amountDuffs > maxBucketDuffs) maxBucketDuffs = point.amountDuffs
  }
  const scale = buildRewardChartScale(maxBucketDuffs)
  const totalCount = validRewards.length

  return {
    points,
    totalDuffs,
    totalCount,
    lifetimeCount,
    averageDuffs: totalDuffs / BigInt(totalCount),
    maxDuffs: scale.max,
    ticks: scale.ticks,
  }
}

export function formatPortfolioRewardPointDate(point: PortfolioRewardPoint, includeYear = true): string {
  if (point.kind === 'month') {
    return point.startDate.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
  }
  return point.startDate.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
}

function collectNodePayoutAddresses(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
  useTrackedFallback = false,
): Set<string> {
  const addresses = new Set<string>()
  if (node.payeeAddress != null && node.payeeAddress.trim() !== '') {
    addresses.add(node.payeeAddress.trim())
  }
  if (isSharedNode(node)) {
    for (const share of node.shares ?? []) {
      const counts = useTrackedFallback
        ? isTrackedWatchOnlyShare(share, walletAddresses)
        : isRealOwnedShare(share, walletAddresses)
      if (counts && share.ownerAddress.trim() !== '') {
        addresses.add(share.ownerAddress.trim())
      }
    }
  }
  return addresses
}

export function attributePortfolioRewards(
  nodes: ReadonlyArray<MasternodeDto>,
  coreTransactions: ReadonlyArray<RewardSourceTransaction>,
  walletAddresses?: ReadonlySet<string>,
  historiesByProTxHash?: ReadonlyMap<string, MasternodeHistoryDto>,
): PortfolioRewardAttribution {
  const earnedByProTxHash = new Map<string, bigint>()
  const countByProTxHash = new Map<string, number>()
  const lastPaidByProTxHash = new Map<string, number>()

  if (nodes.length === 0) {
    return { earnedByProTxHash, countByProTxHash, lastPaidByProTxHash }
  }

  const summary = summarizeWalletMasternodes([...nodes], walletAddresses)
  const historyNodeByTxid = new Map<string, string>()
  if (historiesByProTxHash != null) {
    for (const node of nodes) {
      const history = historiesByProTxHash.get(node.proTxHash)
      if (history == null) continue
      for (const payout of history.payouts) {
        historyNodeByTxid.set(payout.txid.toLowerCase(), node.proTxHash)
        if (payout.time > (lastPaidByProTxHash.get(node.proTxHash) ?? 0)) {
          lastPaidByProTxHash.set(node.proTxHash, payout.time)
        }
      }
    }
  }

  const payoutAddressesByNode = new Map<string, Set<string>>()
  for (const node of nodes) {
    payoutAddressesByNode.set(
      node.proTxHash,
      collectNodePayoutAddresses(node, walletAddresses, summary.isWatchOnlyPortfolio),
    )
  }

  const recordAttribution = (proTxHash: string, amountDuffs: bigint, txTimeSec: number | null): void => {
    if (amountDuffs <= 0n) return
    earnedByProTxHash.set(proTxHash, (earnedByProTxHash.get(proTxHash) ?? 0n) + amountDuffs)
    countByProTxHash.set(proTxHash, (countByProTxHash.get(proTxHash) ?? 0) + 1)
    if (txTimeSec != null && txTimeSec > (lastPaidByProTxHash.get(proTxHash) ?? 0)) {
      lastPaidByProTxHash.set(proTxHash, txTimeSec)
    }
  }

  const attributedTxids = new Set<string>()
  for (const tx of coreTransactions) {
    if (!isMasternodeRewardTransaction(tx)) continue
    const txidLower = tx.txid.toLowerCase()
    const date = normalizeDate(tx.date)
    const txTimeSec = date !== null ? Math.floor(date.getTime() / UNIX_SECOND_MS) : null

    const historyMatch = historyNodeByTxid.get(txidLower)
    if (historyMatch !== undefined) {
      recordAttribution(historyMatch, tx.transferAmount, txTimeSec)
      attributedTxids.add(txidLower)
      continue
    }

    if (tx.blockHeight > 0) {
      const blockMatches = nodes.filter(node => node.lastPaidBlock === tx.blockHeight)
      if (blockMatches.length === 1) {
        recordAttribution(blockMatches[0].proTxHash, tx.transferAmount, txTimeSec)
        attributedTxids.add(txidLower)
        continue
      }
    }

    const voutByAddress = new Map<string, bigint>()
    for (const out of tx.vout) {
      const addr = out.address?.trim() ?? ''
      if (addr === '' || !/^\d+(?:\.\d{1,8})?$/.test(out.value)) continue
      const duffs = dashToDuffs(out.value)
      if (duffs > 0n) voutByAddress.set(addr, (voutByAddress.get(addr) ?? 0n) + duffs)
    }
    if (voutByAddress.size === 0 && tx.address.trim() !== '') {
      voutByAddress.set(tx.address.trim(), tx.transferAmount)
    }

    const matchingNodes = nodes.filter((node) => {
      const addrs = payoutAddressesByNode.get(node.proTxHash)
      if (!addrs || addrs.size === 0) return false
      for (const addr of addrs) {
        if (voutByAddress.has(addr)) return true
      }
      return false
    })

    if (matchingNodes.length === 1) {
      recordAttribution(matchingNodes[0].proTxHash, tx.transferAmount, txTimeSec)
      attributedTxids.add(txidLower)
      continue
    }

    if (matchingNodes.length > 1) {
      const addressOwnerCount = new Map<string, number>()
      for (const node of matchingNodes) {
        for (const addr of payoutAddressesByNode.get(node.proTxHash) ?? []) {
          if (voutByAddress.has(addr)) {
            addressOwnerCount.set(addr, (addressOwnerCount.get(addr) ?? 0) + 1)
          }
        }
      }
      for (const node of matchingNodes) {
        let exclusiveDuffs = 0n
        for (const addr of payoutAddressesByNode.get(node.proTxHash) ?? []) {
          if (addressOwnerCount.get(addr) === 1) {
            exclusiveDuffs += voutByAddress.get(addr) ?? 0n
          }
        }
        if (exclusiveDuffs > 0n) {
          recordAttribution(
            node.proTxHash,
            exclusiveDuffs <= tx.transferAmount ? exclusiveDuffs : tx.transferAmount,
            txTimeSec,
          )
          attributedTxids.add(txidLower)
        }
      }
    }
  }

  if (historiesByProTxHash != null) {
    for (const node of nodes) {
      if ((earnedByProTxHash.get(node.proTxHash) ?? 0n) > 0n) continue
      const stake = resolveNodeStakeBreakdown(node, walletAddresses, summary.isWatchOnlyPortfolio)
      if (stake.effectiveDuffs <= 0n && !summary.isWatchOnlyPortfolio) continue
      const history = historiesByProTxHash.get(node.proTxHash)
      if (history == null || history.payouts.length === 0) continue
      let unattributedTotal = 0n
      let unattributedCount = 0
      for (const payout of history.payouts) {
        if (attributedTxids.has(payout.txid.toLowerCase())) continue
        if (payout.amountDuffs > 0n) {
          unattributedTotal += payout.amountDuffs
          unattributedCount++
        }
      }
      if (unattributedTotal > 0n) {
        earnedByProTxHash.set(node.proTxHash, unattributedTotal)
        countByProTxHash.set(node.proTxHash, unattributedCount)
      }
    }
  }

  return { earnedByProTxHash, countByProTxHash, lastPaidByProTxHash }
}

export function resolveTopPortfolioNode(
  nodes: ReadonlyArray<MasternodeDto>,
  stats: MasternodeStatsDto | null,
  attribution: PortfolioRewardAttribution,
  walletAddresses?: ReadonlySet<string>,
  labelsByAddress?: ReadonlyMap<string, string>,
): TopPortfolioNode | null {
  if (nodes.length === 0) return null
  const summary = summarizeWalletMasternodes([...nodes], walletAddresses)
  const stakedNodes = nodes.filter(
    node => resolveNodeStakeBreakdown(node, walletAddresses, summary.isWatchOnlyPortfolio).effectiveDuffs > 0n,
  )
  const candidates = stakedNodes.length > 0 ? stakedNodes : nodes

  let bestEarner: TopPortfolioNode | null = null
  for (const node of candidates) {
    const earnedDuffs = attribution.earnedByProTxHash.get(node.proTxHash) ?? 0n
    if (earnedDuffs <= 0n) continue
    const payoutCount = attribution.countByProTxHash.get(node.proTxHash) ?? 0
    const stakeDuffs = resolveNodeStakeBreakdown(node, walletAddresses, summary.isWatchOnlyPortfolio).effectiveDuffs
    const apyPercent = tierApyForNodeType(node.type, stats)
    const activeStake = isActiveMasternode(node) ? stakeDuffs : 0n
    const projectedYearlyDuffs = annualProjectedDuffs(activeStake, apyPercent)
    const entry: TopPortfolioNode = {
      kind: 'earner',
      node,
      title: nextPayoutTargetLabel(node, labelsByAddress, walletAddresses),
      earnedDuffs,
      payoutCount,
      projectedYearlyDuffs,
      stakeDuffs,
      apyPercent,
    }
    if (
      bestEarner === null
      || entry.earnedDuffs > bestEarner.earnedDuffs
      || (entry.earnedDuffs === bestEarner.earnedDuffs && entry.payoutCount > bestEarner.payoutCount)
      || (entry.earnedDuffs === bestEarner.earnedDuffs
        && entry.payoutCount === bestEarner.payoutCount
        && entry.node.proTxHash.localeCompare(bestEarner.node.proTxHash) < 0)
    ) {
      bestEarner = entry
    }
  }
  if (bestEarner !== null) return bestEarner

  let bestContributor: TopPortfolioNode | null = null
  for (const node of candidates) {
    const stakeDuffs = resolveNodeStakeBreakdown(node, walletAddresses, summary.isWatchOnlyPortfolio).effectiveDuffs
    const apyPercent = tierApyForNodeType(node.type, stats)
    const activeStake = isActiveMasternode(node) ? stakeDuffs : 0n
    const projectedYearlyDuffs = annualProjectedDuffs(activeStake, apyPercent)
    const entry: TopPortfolioNode = {
      kind: 'contributor',
      node,
      title: nextPayoutTargetLabel(node, labelsByAddress, walletAddresses),
      earnedDuffs: 0n,
      payoutCount: 0,
      projectedYearlyDuffs,
      stakeDuffs,
      apyPercent,
    }
    if (
      bestContributor === null
      || entry.projectedYearlyDuffs > bestContributor.projectedYearlyDuffs
      || (entry.projectedYearlyDuffs === bestContributor.projectedYearlyDuffs && entry.stakeDuffs > bestContributor.stakeDuffs)
      || (entry.projectedYearlyDuffs === bestContributor.projectedYearlyDuffs
        && entry.stakeDuffs === bestContributor.stakeDuffs
        && isActiveMasternode(entry.node) !== isActiveMasternode(bestContributor.node)
        && isActiveMasternode(entry.node))
      || (entry.projectedYearlyDuffs === bestContributor.projectedYearlyDuffs
        && entry.stakeDuffs === bestContributor.stakeDuffs
        && isActiveMasternode(entry.node) === isActiveMasternode(bestContributor.node)
        && entry.node.proTxHash.localeCompare(bestContributor.node.proTxHash) < 0)
    ) {
      bestContributor = entry
    }
  }

  return bestContributor
}

export function resolveBlockTimeSeconds(stats: MasternodeStatsDto | null): number {
  if (
    stats !== null
    && stats.payoutIntervalSeconds != null
    && stats.payoutIntervalBlocks != null
    && Number.isFinite(stats.payoutIntervalSeconds)
    && Number.isFinite(stats.payoutIntervalBlocks)
    && stats.payoutIntervalSeconds > 0
    && stats.payoutIntervalBlocks > 0
  ) {
    return stats.payoutIntervalSeconds / stats.payoutIntervalBlocks
  }
  return DASH_DEFAULT_BLOCK_TIME_SECONDS
}

export function formatHoldingTenure(
  sinceMs: number,
  nowMs: number,
  registeredHeight: number | null = null,
): Pick<PortfolioHoldingTenure, 'primary' | 'secondary'> {
  const clampedSinceMs = Math.min(sinceMs, nowMs)
  const sinceDate = new Date(clampedSinceMs)
  const nowDate = new Date(nowMs)

  const totalMonths = Math.max(
    0,
    (nowDate.getUTCFullYear() - sinceDate.getUTCFullYear()) * MONTHS_PER_YEAR
      + (nowDate.getUTCMonth() - sinceDate.getUTCMonth())
      - (nowDate.getUTCDate() < sinceDate.getUTCDate() ? 1 : 0),
  )

  let primary: string
  if (totalMonths >= MONTHS_PER_YEAR) {
    const years = Math.floor(totalMonths / MONTHS_PER_YEAR)
    const months = totalMonths % MONTHS_PER_YEAR
    primary = months > 0 ? `${years}y ${months}m` : `${years}y`
  } else if (totalMonths >= 1) {
    primary = `${totalMonths}m`
  } else {
    const days = Math.floor((nowMs - clampedSinceMs) / DAY_MS)
    primary = days >= 1 ? `${days}d` : PORTFOLIO_INSIGHTS_COPY.tenureUnderDay
  }

  const sinceMonthYear = sinceDate.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const secondaryParts = [`${PORTFOLIO_INSIGHTS_COPY.tenureSincePrefix} ${sinceMonthYear}`]
  if (registeredHeight != null && Number.isFinite(registeredHeight) && registeredHeight > 0) {
    secondaryParts.push(formatBlockHeight(registeredHeight))
  }

  return {
    primary,
    secondary: secondaryParts.join(MASTERNODE_META_SEPARATOR),
  }
}

export function selectOldestPortfolioNode(
  nodes: ReadonlyArray<MasternodeDto>,
  walletAddresses?: ReadonlySet<string>,
): MasternodeDto | null {
  if (nodes.length === 0) return null
  const summary = summarizeWalletMasternodes([...nodes], walletAddresses)
  const staked = nodes.filter(
    node => resolveNodeStakeBreakdown(node, walletAddresses, summary.isWatchOnlyPortfolio).effectiveDuffs > 0n,
  )
  const confirmed = (staked.length > 0 ? staked : nodes).filter(
    node => node.status !== REGISTERING_MASTERNODE_STATUS,
  )
  const pool = confirmed.length > 0 ? confirmed : (staked.length > 0 ? staked : nodes)

  return [...pool].sort((a, b) => {
    const aHeight = a.registeredHeight != null && a.registeredHeight > 0 ? a.registeredHeight : Number.POSITIVE_INFINITY
    const bHeight = b.registeredHeight != null && b.registeredHeight > 0 ? b.registeredHeight : Number.POSITIVE_INFINITY
    if (aHeight !== bHeight) return aHeight - bHeight
    const aPaidTime = a.lastPaidTime != null && a.lastPaidTime > 0 ? a.lastPaidTime : Number.POSITIVE_INFINITY
    const bPaidTime = b.lastPaidTime != null && b.lastPaidTime > 0 ? b.lastPaidTime : Number.POSITIVE_INFINITY
    if (aPaidTime !== bPaidTime) return aPaidTime - bPaidTime
    const aPaidBlock = a.lastPaidBlock != null && a.lastPaidBlock > 0 ? a.lastPaidBlock : Number.POSITIVE_INFINITY
    const bPaidBlock = b.lastPaidBlock != null && b.lastPaidBlock > 0 ? b.lastPaidBlock : Number.POSITIVE_INFINITY
    if (aPaidBlock !== bPaidBlock) return aPaidBlock - bPaidBlock
    return a.proTxHash.localeCompare(b.proTxHash)
  })[0] ?? null
}

export function extractRegistrationTimeMsFromHistory(history: MasternodeHistoryDto | null | undefined): number | null {
  if (history == null) return null
  const registration = history.providerTransactions.find(
    tx => tx.type.trim().toUpperCase() === 'PROVIDER_REGISTRATION' && Number.isFinite(tx.time) && tx.time > 0,
  )
  if (registration != null) return registration.time * UNIX_SECOND_MS
  let earliestSec: number | null = null
  for (const tx of history.providerTransactions) {
    if (Number.isFinite(tx.time) && tx.time > 0 && (earliestSec === null || tx.time < earliestSec)) {
      earliestSec = tx.time
    }
  }
  for (const payout of history.payouts) {
    if (Number.isFinite(payout.time) && payout.time > 0 && (earliestSec === null || payout.time < earliestSec)) {
      earliestSec = payout.time
    }
  }
  return earliestSec !== null ? earliestSec * UNIX_SECOND_MS : null
}

export function resolvePortfolioTenure({
  nodes,
  stats,
  coreTransactions,
  tipHeight,
  nowMs,
  walletAddresses,
  historiesByProTxHash,
  fallbackRegistrationMs,
  fallbackLoading = false,
}: ResolveTenureInput): PortfolioHoldingTenure {
  if (nodes.length === 0) {
    return {
      status: 'unavailable',
      primary: MASTERNODE_STATS_PLACEHOLDER,
      secondary: PORTFOLIO_INSIGHTS_COPY.tenureUnavailableSecondary,
      sinceMs: null,
      registeredHeight: null,
      proTxHash: null,
    }
  }

  const oldest = selectOldestPortfolioNode(nodes, walletAddresses)
  if (oldest === null) {
    return {
      status: 'unavailable',
      primary: MASTERNODE_STATS_PLACEHOLDER,
      secondary: PORTFOLIO_INSIGHTS_COPY.tenureUnavailableSecondary,
      sinceMs: null,
      registeredHeight: null,
      proTxHash: null,
    }
  }

  if (nodes.every(node => node.status === REGISTERING_MASTERNODE_STATUS)) {
    return {
      status: 'confirming',
      primary: PORTFOLIO_INSIGHTS_COPY.tenureConfirmingPrimary,
      secondary: PORTFOLIO_INSIGHTS_COPY.tenureConfirmingSecondary,
      sinceMs: null,
      registeredHeight: null,
      proTxHash: oldest.proTxHash,
    }
  }

  const coreByHash = new Map<string, Pick<Transaction, 'txid' | 'date' | 'blockHeight'>>()
  for (const tx of coreTransactions) {
    coreByHash.set(tx.txid.toLowerCase(), tx)
  }

  let earliestMs: number | null = null
  let earliestHeight: number | null = oldest.registeredHeight != null && oldest.registeredHeight > 0
    ? oldest.registeredHeight
    : null
  let earliestHash = oldest.proTxHash

  for (const node of nodes) {
    const coreReg = coreByHash.get(node.proTxHash.toLowerCase())
    const coreDate = coreReg ? normalizeDate(coreReg.date) : null
    const historyMs = extractRegistrationTimeMsFromHistory(historiesByProTxHash?.get(node.proTxHash))
    const candidateMs = coreDate !== null ? coreDate.getTime() : historyMs
    if (candidateMs !== null && (earliestMs === null || candidateMs < earliestMs)) {
      earliestMs = candidateMs
      earliestHash = node.proTxHash
      const candidateHeight = node.registeredHeight ?? (coreReg && coreReg.blockHeight > 0 ? coreReg.blockHeight : null)
      earliestHeight = candidateHeight != null && candidateHeight > 0 ? candidateHeight : earliestHeight
    }
  }

  const effectiveTip = Math.max(
    tipHeight ?? 0,
    stats?.walletLastRewardBlock ?? 0,
    ...nodes.map(node => node.lastPaidBlock ?? 0),
    ...nodes.map(node => node.registeredHeight ?? 0),
  )

  if (earliestMs === null && oldest.registeredHeight != null && oldest.registeredHeight > 0 && effectiveTip >= oldest.registeredHeight) {
    const blockSeconds = resolveBlockTimeSeconds(stats)
    const blocksElapsed = effectiveTip - oldest.registeredHeight
    earliestMs = nowMs - Math.round(blocksElapsed * blockSeconds * UNIX_SECOND_MS)
    earliestHeight = oldest.registeredHeight
    earliestHash = oldest.proTxHash
  }

  if (earliestMs === null && fallbackRegistrationMs != null && Number.isFinite(fallbackRegistrationMs) && fallbackRegistrationMs > 0) {
    earliestMs = fallbackRegistrationMs
  }

  if (earliestMs !== null) {
    const formatted = formatHoldingTenure(earliestMs, nowMs, earliestHeight)
    return {
      status: 'ready',
      primary: formatted.primary,
      secondary: formatted.secondary,
      sinceMs: earliestMs,
      registeredHeight: earliestHeight,
      proTxHash: earliestHash,
    }
  }

  if (fallbackLoading) {
    return {
      status: 'loading',
      primary: PORTFOLIO_INSIGHTS_COPY.tenureLoadingPrimary,
      secondary: PORTFOLIO_INSIGHTS_COPY.tenureLoadingSecondary,
      sinceMs: null,
      registeredHeight: earliestHeight,
      proTxHash: oldest.proTxHash,
    }
  }

  return {
    status: 'unavailable',
    primary: MASTERNODE_STATS_PLACEHOLDER,
    secondary: earliestHeight !== null
      ? formatBlockHeight(earliestHeight)
      : PORTFOLIO_INSIGHTS_COPY.tenureUnavailableSecondary,
    sinceMs: null,
    registeredHeight: earliestHeight,
    proTxHash: oldest.proTxHash,
  }
}

export function resolveMasternodesViewFlags({
  detailParam,
  tabParam,
  registerParam,
  participateParam,
  persistedWizardActive,
}: MasternodesViewFlagsInput): MasternodesViewFlags {
  const tab = enumParam(MasternodesTab, tabParam, MasternodesTab.Overview)
  const registering = detailParam == null
    && (registerParam === '1'
      || (tabParam == null && participateParam !== '1' && persistedWizardActive))
  const participating = detailParam == null && !registering && participateParam === '1'
  return { tab, registering, participating }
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
