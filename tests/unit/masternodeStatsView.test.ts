import { describe, expect, it } from 'vitest'
import type { MasternodeDto, MasternodeStatsDto } from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import { REMOVE_IMPORTED_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  PORTFOLIO_REWARDS_PERIOD_DAYS,
  PORTFOLIO_REWARDS_PERIOD_OPTIONS,
} from '@renderer/constants/masternodeStats'
import {
  buildActiveNetworkTooltipRows,
  formatActiveNetworkBreakdown,
  formatActiveNetworkCounts,
  formatApyPercent,
  formatCompactCount,
  formatDashboardNodeCountsSubtitle,
  formatLastRewardSubtitle,
  formatNetworkApySummary,
  formatNetworkNodesSubtitle,
  formatNextCycleSubtitle,
  formatPayoutCadenceSubtitle,
  formatPayoutIntervalDays,
  formatWalletNodeCountsSubtitle,
  isWatchOnlyNode,
  removeImportedKeysMenuLabel,
  resolveOverviewHeroNodeType,
  summarizeWalletMasternodes,
} from '@renderer/utils/masternodeStatsView'

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'Xcol1',
    serviceAddress: '1.2.3.4:9999',
    countryCode: 'DE',
    payeeAddress: 'Xpay1',
    ownerAddress: 'Xown1',
    votingAddress: 'Xvot1',
    operatorPublicKey: 'c'.repeat(96),
    ownerKeyIndex: 0,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 2_000_000,
    lastPaidTime: 1_700_000_000,
    registeredHeight: 1_900_000,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

function makeStats(overrides: Partial<MasternodeStatsDto> = {}): MasternodeStatsDto {
  return {
    total: 4200,
    regular: 3800,
    evo: 400,
    enabled: 4100,
    banned: 100,
    regularApyPercent: 7.456,
    evoApyPercent: 9.12,
    payoutIntervalBlocks: 3800,
    payoutIntervalSeconds: 604_800,
    walletRewardsDuffs: 12n * DUFFS_PER_DASH + 50_000_000n,
    walletRewardCount: 5,
    walletLastRewardTime: 1_700_000_000,
    walletLastRewardBlock: 2_100_000,
    ...overrides,
  }
}

describe('masternodeStatsView', () => {
  it('formats APY percentages with graceful placeholders', () => {
    expect(formatApyPercent(7.456)).toBe('7.46%')
    expect(formatApyPercent(0)).toBe('0.00%')
    expect(formatApyPercent(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatApyPercent(undefined)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatApyPercent(Number.NaN)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatApyPercent(-1)).toBe(MASTERNODE_STATS_PLACEHOLDER)
  })

  it('formats payout intervals in days or hours', () => {
    expect(formatPayoutIntervalDays(604_800)).toBe('~7.0 days')
    expect(formatPayoutIntervalDays(14_400)).toBe('~4h')
    expect(formatPayoutIntervalDays(300)).toBe('~1h')
    expect(formatPayoutIntervalDays(0)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatPayoutIntervalDays(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
  })

  it('formats interval subtitles and next cycle subtitles', () => {
    expect(formatPayoutCadenceSubtitle(604_800, 3800)).toBe('~7.0 days · 3,800 blocks')
    expect(formatPayoutCadenceSubtitle(null, 3800)).toBe('3,800 blocks')
    expect(formatPayoutCadenceSubtitle(604_800, null)).toBe('~7.0 days')
    expect(formatPayoutCadenceSubtitle(null, null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatNextCycleSubtitle(604_800, 3800)).toBe('Next cycle ~7.0 days · 3,800 blocks')
    expect(formatNextCycleSubtitle(604_800, null)).toBe('Next cycle ~7.0 days')
    expect(formatNextCycleSubtitle(null, null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
  })

  it('formats counts, APY summary, and network subtitle with null fallbacks', () => {
    expect(formatCompactCount(4200)).toBe('4,200')
    expect(formatCompactCount(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatNetworkApySummary(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatNetworkApySummary(makeStats())).toBe('MN 7.46% · Evo 9.12%')
    expect(formatNetworkApySummary(makeStats({ evoApyPercent: null }))).toBe('MN 7.46% · Evo —')
    expect(formatNetworkNodesSubtitle(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatNetworkNodesSubtitle(makeStats())).toBe('3,800 Masternodes · 400 EvoNodes · 100 Banned')
    expect(formatActiveNetworkCounts(null)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatActiveNetworkCounts(makeStats())).toBe('4,100 / 4,200')
    expect(formatActiveNetworkBreakdown(null)).toBeNull()
    expect(formatActiveNetworkBreakdown(makeStats())).toBe('3,800 MN · 400 Evo')
  })

  it('chooses Evo hero art when wallet holds at least one EvoNode and Regular otherwise', () => {
    expect(resolveOverviewHeroNodeType([])).toBe('Regular')
    expect(resolveOverviewHeroNodeType([makeNode({ type: 'Regular' })])).toBe('Regular')
    expect(resolveOverviewHeroNodeType([makeNode({ type: 'Regular' }), makeNode({ type: 'Evo' })])).toBe('Evo')
  })

  it('formats last reward subtitle across null, empty, timestamp, and block-only states', () => {
    const now = 1_700_007_200_000
    expect(formatLastRewardSubtitle(null, now)).toBe(MASTERNODE_STATS_PLACEHOLDER)
    expect(formatLastRewardSubtitle(makeStats({ walletRewardCount: 0 }), now)).toBe(MASTERNODE_STATS_OVERVIEW_COPY.noPayoutsYet)
    expect(formatLastRewardSubtitle(makeStats({ walletRewardCount: 1, walletLastRewardTime: 1_700_000_000 }), now)).toBe('1 payout · 2h ago')
    expect(formatLastRewardSubtitle(makeStats({ walletRewardCount: 3, walletLastRewardTime: null, walletLastRewardBlock: 2_100_000 }), now)).toBe('3 payouts · #2,100,000')
    expect(formatLastRewardSubtitle(makeStats({ walletRewardCount: 2, walletLastRewardTime: null, walletLastRewardBlock: null }), now)).toBe('2 payouts')
  })

  it('identifies watch-only nodes accurately', () => {
    expect(isWatchOnlyNode(makeNode())).toBe(false)
    expect(isWatchOnlyNode(makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner'],
      importedSigningRoles: ['owner'],
    }))).toBe(false)
    expect(isWatchOnlyNode(makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner'],
      importedSigningRoles: [],
    }))).toBe(true)
    expect(isWatchOnlyNode(makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['operator'],
      importedSigningRoles: [],
    }))).toBe(true)
    expect(isWatchOnlyNode(makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner'],
      importedSigningRoles: [],
    }), new Set(['Xcol1']))).toBe(false)
    expect(isWatchOnlyNode(makeNode({
      isShared: true,
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: [],
      importedSigningRoles: [],
      shares: [{ ownerAddress: 'Xsh1', amountDuffs: 25_000_000_000n, keyIndex: null, imported: true, canSign: false }],
    }))).toBe(true)
    expect(isWatchOnlyNode(makeNode({
      isShared: true,
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: [],
      importedSigningRoles: [],
      shares: [{ ownerAddress: 'Xsh1', amountDuffs: 25_000_000_000n, keyIndex: null, imported: true, canSign: true }],
    }))).toBe(false)
  })

  it('summarizes wallet masternodes and excludes watch-only stake when real stake exists', () => {
    const empty = summarizeWalletMasternodes([])
    expect(empty).toEqual({
      soloCount: 0,
      sharedCount: 0,
      totalCount: 0,
      activeCount: 0,
      bannedCount: 0,
      watchOnlyCount: 0,
      soloStakeDuffs: 0n,
      sharedStakeDuffs: 0n,
      totalStakeDuffs: 0n,
      trackedSoloStakeDuffs: 0n,
      trackedSharedStakeDuffs: 0n,
      trackedStakeDuffs: 0n,
      effectiveSoloStakeDuffs: 0n,
      effectiveSharedStakeDuffs: 0n,
      effectiveStakeDuffs: 0n,
      activeEffectiveStakeDuffs: 0n,
      isWatchOnlyPortfolio: false,
    })
    expect(formatWalletNodeCountsSubtitle(empty)).toBe(MASTERNODE_STATS_OVERVIEW_COPY.noNodesLinked)

    const soloActive = makeNode({ proTxHash: '1'.repeat(64), type: 'Regular', status: 'ENABLED' })
    const soloWatchOwner = makeNode({
      proTxHash: '2'.repeat(64),
      type: 'Evo',
      status: 'POSE_BANNED',
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner'],
      importedSigningRoles: [],
    })
    const sharedActive = makeNode({
      proTxHash: '3'.repeat(64),
      type: 'Evo',
      status: 'ENABLED',
      isShared: true,
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      shares: [
        { ownerAddress: 'XownShare', amountDuffs: 100_000_000_000n, keyIndex: 0, imported: false, canSign: true },
        { ownerAddress: 'XwatchShare', amountDuffs: 50_000_000_000n, keyIndex: null, imported: true, canSign: false },
        { ownerAddress: 'XotherShare', amountDuffs: 250_000_000_000n, keyIndex: null, imported: false, canSign: false },
      ],
    })

    const summary = summarizeWalletMasternodes([soloActive, soloWatchOwner, sharedActive])
    expect(summary.soloCount).toBe(2)
    expect(summary.sharedCount).toBe(1)
    expect(summary.totalCount).toBe(3)
    expect(summary.activeCount).toBe(2)
    expect(summary.bannedCount).toBe(1)
    expect(summary.watchOnlyCount).toBe(1)
    expect(summary.soloStakeDuffs).toBe(100_000_000_000n)
    expect(summary.sharedStakeDuffs).toBe(100_000_000_000n)
    expect(summary.totalStakeDuffs).toBe(200_000_000_000n)
    expect(summary.trackedSoloStakeDuffs).toBe(400_000_000_000n)
    expect(summary.trackedSharedStakeDuffs).toBe(50_000_000_000n)
    expect(summary.trackedStakeDuffs).toBe(450_000_000_000n)
    expect(summary.isWatchOnlyPortfolio).toBe(false)
    expect(summary.effectiveStakeDuffs).toBe(200_000_000_000n)
    expect(formatWalletNodeCountsSubtitle(summary)).toBe('2 Active · 1 Banned · 1 Watch-only')
    expect(formatDashboardNodeCountsSubtitle(summary)).toBe('2 Active · 1 Banned · 1 Shared')
  })

  it('chooses singular or plural remove imported key menu label', () => {
    expect(removeImportedKeysMenuLabel(1)).toBe(REMOVE_IMPORTED_KEYS_COPY.triggerSingle)
    expect(removeImportedKeysMenuLabel(2)).toBe(REMOVE_IMPORTED_KEYS_COPY.triggerPlural)
  })

  it('exposes 30 days, 60 days, and All portfolio rewards period options', () => {
    expect(PORTFOLIO_REWARDS_PERIOD_DAYS).toEqual({ '30d': 30, '60d': 60 })
    expect(PORTFOLIO_REWARDS_PERIOD_OPTIONS).toEqual([
      { value: '30d', label: '30 days' },
      { value: '60d', label: '60 days' },
      { value: 'all', label: 'All' },
    ])
  })

  it('builds structured tooltip rows for active network counts', () => {
    expect(buildActiveNetworkTooltipRows(null)).toEqual([])
    expect(buildActiveNetworkTooltipRows(makeStats({
      total: 426,
      regular: 352,
      evo: 74,
      enabled: 125,
      banned: 301,
    }))).toEqual([
      { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipEnabledLabel, value: '125', tone: 'active' },
      { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipBannedLabel, value: '301', tone: 'banned' },
      { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipTotalLabel, value: '426', tone: 'total', dividerBefore: true },
      { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipRegularLabel, value: '352', tone: 'muted' },
      { label: MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipEvoLabel, value: '74', tone: 'muted' },
    ])
  })
})
