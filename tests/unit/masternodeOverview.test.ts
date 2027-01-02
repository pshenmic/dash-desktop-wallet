import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { MasternodeDto, MasternodeHistoryDto, MasternodeStatsDto } from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import {
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  PORTFOLIO_REWARDS_PERIOD_OPTIONS,
} from '@renderer/constants/masternodeStats'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import type { RewardSourceTransaction } from '@renderer/types/MasternodeStats'
import {
  attributePortfolioRewards,
  buildPortfolioRewardsChart,
  buildPortfolioYieldMix,
  computeNextPayout,
  computePortfolioProjection,
  formatHoldingTenure,
  resolveMasternodesViewFlags,
  resolvePortfolioTenure,
  resolveTopPortfolioNode,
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
    serviceAddress: '45.67.89.10:9999',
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
    regularApyPercent: 7.46,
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

function makeRewardTx(overrides: Partial<RewardSourceTransaction> = {}): RewardSourceTransaction {
  return {
    txid: 'f'.repeat(64),
    type: 'COINBASE',
    direction: 1,
    transferAmount: 112_500_000n,
    date: new Date('2026-12-15T12:00:00Z'),
    blockHeight: 2_100_000,
    address: 'Xpay1',
    vout: [{ value: '1.125', n: 0, address: 'Xpay1', spentTxId: '', spentIndex: 0, spentHeight: 0 }],
    ...overrides,
  }
}

describe('masternodeOverview', () => {
  describe('resolveMasternodesViewFlags', () => {
    it('defaults to Overview tab and opens Register wizard from ?register=1 regardless of active tab', () => {
      expect(resolveMasternodesViewFlags({
        detailParam: null,
        tabParam: null,
        registerParam: null,
        participateParam: null,
        persistedWizardActive: false,
      })).toEqual({
        tab: MasternodesTab.Overview,
        registering: false,
        participating: false,
      })

      for (const tabParam of [null, 'overview', 'nodes', 'shared']) {
        expect(resolveMasternodesViewFlags({
          detailParam: null,
          tabParam,
          registerParam: '1',
          participateParam: null,
          persistedWizardActive: false,
        })).toEqual({
          tab: tabParam === 'nodes'
            ? MasternodesTab.Nodes
            : tabParam === 'shared'
              ? MasternodesTab.Shared
              : MasternodesTab.Overview,
          registering: true,
          participating: false,
        })
      }

      expect(resolveMasternodesViewFlags({
        detailParam: null,
        tabParam: null,
        registerParam: null,
        participateParam: null,
        persistedWizardActive: true,
      }).registering).toBe(true)

      expect(resolveMasternodesViewFlags({
        detailParam: null,
        tabParam: 'nodes',
        registerParam: null,
        participateParam: null,
        persistedWizardActive: true,
      }).registering).toBe(false)

      expect(resolveMasternodesViewFlags({
        detailParam: 'a'.repeat(64),
        tabParam: null,
        registerParam: '1',
        participateParam: null,
        persistedWizardActive: true,
      })).toEqual({
        tab: MasternodesTab.Overview,
        registering: false,
        participating: false,
      })
    })
  })

  describe('Watch-Only Rule & Projected Yield', () => {
    it('excludes watch-only solo and shared nodes when wallet holds real stake', () => {
      const realSolo = makeNode({
        proTxHash: '1'.repeat(64),
        type: 'Regular',
        status: 'ENABLED',
      })
      const watchOnlyOwnerSolo = makeNode({
        proTxHash: '2'.repeat(64),
        type: 'Evo',
        status: 'ENABLED',
        collateralAddress: 'XexternalCollateral',
        ownerAddress: 'XexternalOwner',
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
        importedRoles: ['owner'],
        importedSigningRoles: [],
      })
      const watchOnlyShare = makeNode({
        proTxHash: '3'.repeat(64),
        type: 'Evo',
        status: 'ENABLED',
        isShared: true,
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
        shares: [
          { ownerAddress: 'XwatchShare', amountDuffs: 200n * DUFFS_PER_DASH, keyIndex: null, imported: true, canSign: false },
        ],
      })

      const stats = makeStats({ regularApyPercent: 7.2, evoApyPercent: 9.6 })
      const summary = summarizeWalletMasternodes([realSolo, watchOnlyOwnerSolo, watchOnlyShare], new Set(['Xcol1']))
      expect(summary.isWatchOnlyPortfolio).toBe(false)
      expect(summary.totalStakeDuffs).toBe(1_000n * DUFFS_PER_DASH)
      expect(summary.effectiveStakeDuffs).toBe(1_000n * DUFFS_PER_DASH)
      expect(summary.trackedStakeDuffs).toBe(4_200n * DUFFS_PER_DASH)

      const projection = computePortfolioProjection([realSolo, watchOnlyOwnerSolo, watchOnlyShare], stats, new Set(['Xcol1']))
      expect(projection.yearlyDuffs).toBe(72n * DUFFS_PER_DASH)
      expect(projection.monthlyDuffs).toBe(6n * DUFFS_PER_DASH)
      expect(projection.blendedApyPercent).toBeCloseTo(7.2, 2)
      expect(projection.monthlyWithUnitLabel).toBe('~6.00 Dash / mo')
      expect(projection.yearlyWithApyLabel).toBe('~72.0 Dash / yr · 7.20% APY')
    })

    it('falls back to tracked stake with isWatchOnlyPortfolio=true when 100% of nodes are watch-only', () => {
      const watchOnlyOwnerSolo = makeNode({
        proTxHash: '2'.repeat(64),
        type: 'Evo',
        status: 'ENABLED',
        collateralAddress: 'XexternalCollateral',
        ownerAddress: 'XexternalOwner',
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
        importedRoles: ['owner'],
        importedSigningRoles: [],
      })
      const watchOnlyShared = makeNode({
        proTxHash: '3'.repeat(64),
        type: 'Regular',
        status: 'ENABLED',
        isShared: true,
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
        shares: [
          { ownerAddress: 'XwatchShare', amountDuffs: 250n * DUFFS_PER_DASH, keyIndex: null, imported: true, canSign: false },
          { ownerAddress: 'Xstranger', amountDuffs: 750n * DUFFS_PER_DASH, keyIndex: null, imported: false, canSign: false },
        ],
      })

      const stats = makeStats({ regularApyPercent: 8.0, evoApyPercent: 10.0 })
      const summary = summarizeWalletMasternodes([watchOnlyOwnerSolo, watchOnlyShared], new Set())
      expect(summary.totalStakeDuffs).toBe(0n)
      expect(summary.trackedStakeDuffs).toBe(4_250n * DUFFS_PER_DASH)
      expect(summary.isWatchOnlyPortfolio).toBe(true)
      expect(summary.effectiveStakeDuffs).toBe(4_250n * DUFFS_PER_DASH)

      const projection = computePortfolioProjection([watchOnlyOwnerSolo, watchOnlyShared], stats, new Set())
      expect(projection.yearlyDuffs).toBe(420n * DUFFS_PER_DASH)
      expect(projection.monthlyDuffs).toBe(35n * DUFFS_PER_DASH)
      expect(projection.blendedApyPercent).toBeCloseTo((420 / 4250) * 100, 2)
    })

    it('treats imported owner address with wallet-owned collateral address as real owned stake', () => {
      const walletCollateralNode = makeNode({
        ownerKeyIndex: null,
        votingKeyIndex: null,
        operatorKeyIndex: null,
        collateralAddress: 'XmyWalletCollateral',
        ownerAddress: 'XextOwner',
        importedRoles: ['owner'],
        importedSigningRoles: [],
      })
      const summary = summarizeWalletMasternodes([walletCollateralNode], new Set(['XmyWalletCollateral']))
      expect(summary.isWatchOnlyPortfolio).toBe(false)
      expect(summary.totalStakeDuffs).toBe(1_000n * DUFFS_PER_DASH)
    })
  })

  describe('computeNextPayout', () => {
    it('picks the earliest upcoming payout countdown across active nodes and never returns Ended when overdue', () => {
      const stats = makeStats({ payoutIntervalSeconds: 604_800 })
      const nowSec = 1_700_400_000
      const laterNode = makeNode({
        proTxHash: '1'.repeat(64),
        serviceAddress: '10.20.30.40:9999',
        lastPaidTime: nowSec - 100_000,
      })
      const soonerNode = makeNode({
        proTxHash: '2'.repeat(64),
        serviceAddress: '45.67.89.10:9999',
        lastPaidTime: nowSec - (604_800 - (2 * 86_400 + 14 * 3_600)),
      })

      const countdown = computeNextPayout([laterNode, soonerNode], stats, nowSec * 1_000)
      expect(countdown.kind).toBe('countdown')
      expect(countdown.primary).toBe('~2d 14h')
      expect(countdown.secondary).toBe('45.67.89.10 · ~7.0 days cycle')
      expect(countdown.targetProTxHash).toBe(soonerNode.proTxHash)

      const overdue = computeNextPayout(
        [makeNode({ lastPaidTime: nowSec - 700_000, serviceAddress: '45.67.89.10:9999' })],
        stats,
        nowSec * 1_000,
      )
      expect(overdue.kind).toBe('due-soon')
      expect(overdue.primary).toBe('Due soon')
      expect(overdue.primary).not.toBe('Ended')
    })

    it('handles First cycle, After confirmation, Paused (PoSe ban), and stats === null states', () => {
      const stats = makeStats({ payoutIntervalSeconds: 604_800 })
      const nowMs = 1_700_400_000_000

      expect(computeNextPayout([makeNode()], null, nowMs)).toEqual({
        kind: 'syncing',
        primary: MASTERNODE_STATS_PLACEHOLDER,
        secondary: MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutSyncing,
        targetProTxHash: null,
        estimatedNextTimeSec: null,
      })

      const firstCycle = computeNextPayout([makeNode({ lastPaidTime: 0, lastPaidBlock: 0 })], stats, nowMs)
      expect(firstCycle.kind).toBe('first-cycle')
      expect(firstCycle.primary).toBe('First cycle')
      expect(firstCycle.secondary).toBe('~7.0 days cycle')

      const registering = computeNextPayout([makeNode({ status: 'REGISTERING', lastPaidTime: null })], stats, nowMs)
      expect(registering.kind).toBe('after-confirmation')
      expect(registering.primary).toBe('After confirmation')
      expect(registering.secondary).toBe('~7.0 days cycle')

      const banned = computeNextPayout([makeNode({ status: 'POSE_BANNED' })], stats, nowMs)
      expect(banned.kind).toBe('paused')
      expect(banned.primary).toBe('Paused (PoSe ban)')
    })
  })

  describe('buildPortfolioRewardsChart', () => {
    it('filters strictly to incoming COINBASE rewards and aggregates same-day payouts across calendar periods', () => {
      const nowMs = new Date('2026-12-26T12:00:00Z').getTime()
      const txs: RewardSourceTransaction[] = [
        makeRewardTx({ txid: '1'.repeat(64), date: new Date('2026-12-20T08:00:00Z'), transferAmount: 100_000_000n }),
        makeRewardTx({ txid: '2'.repeat(64), date: new Date('2026-12-20T18:00:00Z'), transferAmount: 150_000_000n }),
        makeRewardTx({ txid: '3'.repeat(64), date: new Date('2026-11-05T12:00:00Z'), transferAmount: 200_000_000n }),
        makeRewardTx({ txid: '4'.repeat(64), date: new Date('2026-06-10T12:00:00Z'), transferAmount: 300_000_000n }),
        makeRewardTx({ txid: '5'.repeat(64), type: 'CLASSIC', direction: 1, transferAmount: 999_000_000n }),
        makeRewardTx({ txid: '6'.repeat(64), type: 'COINBASE', direction: -1, transferAmount: 500_000_000n }),
      ]

      const chart30d = buildPortfolioRewardsChart(txs, '30d', nowMs)
      expect(chart30d.lifetimeCount).toBe(4)
      expect(chart30d.totalCount).toBe(2)
      expect(chart30d.totalDuffs).toBe(250_000_000n)
      expect(chart30d.averageDuffs).toBe(125_000_000n)
      expect(chart30d.points).toHaveLength(30)
      expect(chart30d.points[0].key).toBe('2026-11-27')
      expect(chart30d.points.at(-1)?.key).toBe('2026-12-26')
      const dec20 = chart30d.points.find(point => point.key === '2026-12-20')
      expect(dec20?.count).toBe(2)
      expect(dec20?.amountDuffs).toBe(250_000_000n)
      expect(chart30d.points.filter(point => point.amountDuffs === 0n)).toHaveLength(29)

      const chart60d = buildPortfolioRewardsChart(txs, '60d', nowMs)
      expect(chart60d.totalCount).toBe(3)
      expect(chart60d.totalDuffs).toBe(450_000_000n)
      expect(chart60d.averageDuffs).toBe(150_000_000n)
      expect(chart60d.points).toHaveLength(60)
      expect(chart60d.points[0].key).toBe('2026-10-28')
      expect(chart60d.points.at(-1)?.key).toBe('2026-12-26')
      expect(chart60d.points.filter(point => point.amountDuffs > 0n)).toHaveLength(2)

      const chartAll = buildPortfolioRewardsChart(txs, 'all', nowMs)
      expect(chartAll.totalCount).toBe(4)
      expect(chartAll.totalDuffs).toBe(750_000_000n)
      expect(chartAll.averageDuffs).toBe(187_500_000n)
      expect(chartAll.points).toHaveLength(3)
      expect(chartAll.points.every(point => point.amountDuffs > 0n)).toBe(true)
    })

    it('returns empty points when there are 0 rewards in the selected period and uses human-readable labels', () => {
      const nowMs = new Date('2026-12-26T12:00:00Z').getTime()
      const oldOnly: RewardSourceTransaction[] = [
        makeRewardTx({ txid: '4'.repeat(64), date: new Date('2026-06-10T12:00:00Z'), transferAmount: 300_000_000n }),
      ]
      const empty30d = buildPortfolioRewardsChart(oldOnly, '30d', nowMs)
      expect(empty30d.points).toEqual([])
      expect(empty30d.totalCount).toBe(0)
      expect(empty30d.lifetimeCount).toBe(1)
      expect(empty30d.averageDuffs).toBe(0n)

      expect(PORTFOLIO_REWARDS_PERIOD_OPTIONS).toEqual([
        { value: '30d', label: '30 days' },
        { value: '60d', label: '60 days' },
        { value: 'all', label: 'All' },
      ])
    })
  })

  describe('buildPortfolioYieldMix & resolveTopPortfolioNode', () => {
    it('computes 4-tier yield mix sorted by highest projected yield and routes drill-downs accurately', () => {
      const soloReg = makeNode({ proTxHash: '1'.repeat(64), type: 'Regular', status: 'ENABLED' })
      const soloEvo = makeNode({ proTxHash: '2'.repeat(64), type: 'Evo', status: 'ENABLED' })
      const sharedEvo = makeNode({
        proTxHash: '3'.repeat(64),
        type: 'Evo',
        status: 'ENABLED',
        isShared: true,
        ownerKeyIndex: null,
        shares: [{ ownerAddress: 'Xsh1', amountDuffs: 500n * DUFFS_PER_DASH, keyIndex: 0, imported: false, canSign: true }],
      })
      const stats = makeStats({ regularApyPercent: 7.0, evoApyPercent: 10.0 })

      const mix = buildPortfolioYieldMix([soloReg, soloEvo, sharedEvo], stats)
      expect(mix.visibleBuckets.map(b => b.key)).toEqual(['solo-evo', 'solo-regular', 'shared-evo'])
      expect(mix.visibleBuckets[0].targetTab).toBe(MasternodesTab.Nodes)
      expect(mix.visibleBuckets[2].targetTab).toBe(MasternodesTab.Shared)
      expect(mix.totalProjectedYearlyDuffs).toBe(520n * DUFFS_PER_DASH)
      expect(mix.visibleBuckets[0].yieldSharePercent).toBeCloseTo((400 / 520) * 100, 1)
    })

    it('attributes wallet COINBASE rewards to top earner and falls back to top activeStake * tierApy contributor', () => {
      const regNode = makeNode({ proTxHash: '1'.repeat(64), type: 'Regular', payeeAddress: 'XpayReg', lastPaidBlock: 2_000_010 })
      const evoNode = makeNode({ proTxHash: '2'.repeat(64), type: 'Evo', payeeAddress: 'XpayEvo', lastPaidBlock: 2_000_020 })
      const stats = makeStats({ regularApyPercent: 7.0, evoApyPercent: 9.5 })

      const emptyAttribution = attributePortfolioRewards([regNode, evoNode], [])
      const fallbackTop = resolveTopPortfolioNode([regNode, evoNode], stats, emptyAttribution)
      expect(fallbackTop?.kind).toBe('contributor')
      expect(fallbackTop?.node.proTxHash).toBe(evoNode.proTxHash)

      const rewardTxs: RewardSourceTransaction[] = [
        makeRewardTx({
          txid: 'a1'.repeat(32),
          blockHeight: 2_000_010,
          address: 'XpayReg',
          transferAmount: 5n * DUFFS_PER_DASH,
          vout: [{ value: '5', n: 0, address: 'XpayReg', spentTxId: '', spentIndex: 0, spentHeight: 0 }],
        }),
        makeRewardTx({
          txid: 'b2'.repeat(32),
          blockHeight: 2_000_015,
          address: 'XpayReg',
          transferAmount: 5n * DUFFS_PER_DASH,
          vout: [{ value: '5', n: 0, address: 'XpayReg', spentTxId: '', spentIndex: 0, spentHeight: 0 }],
        }),
      ]
      const attribution = attributePortfolioRewards([regNode, evoNode], rewardTxs)
      const earnerTop = resolveTopPortfolioNode([regNode, evoNode], stats, attribution)
      expect(earnerTop?.kind).toBe('earner')
      expect(earnerTop?.node.proTxHash).toBe(regNode.proTxHash)
      expect(earnerTop?.earnedDuffs).toBe(10n * DUFFS_PER_DASH)
      expect(earnerTop?.payoutCount).toBe(2)
    })
  })

  describe('resolvePortfolioTenure', () => {
    it('formats tenure accurately across P2P height math, history ProRegTx, and RPC getTransactionByHash fallback', () => {
      const nowMs = new Date('2026-12-26T12:00:00Z').getTime()
      const aug2025Ms = new Date('2025-08-15T12:00:00Z').getTime()

      expect(formatHoldingTenure(aug2025Ms, nowMs)).toEqual({
        primary: '1y 4m',
        secondary: 'Since Aug 2025',
      })

      const p2pNode = makeNode({ registeredHeight: 1_900_000 })
      const blockSeconds = 157.5
      const blocksIn16Months = Math.round(((nowMs - aug2025Ms) / 1_000) / blockSeconds)
      const p2pTenure = resolvePortfolioTenure({
        nodes: [p2pNode],
        stats: makeStats({ payoutIntervalBlocks: 4000, payoutIntervalSeconds: 4000 * blockSeconds }),
        coreTransactions: [],
        tipHeight: 1_900_000 + blocksIn16Months,
        nowMs,
      })
      expect(p2pTenure.status).toBe('ready')
      expect(p2pTenure.primary).toBe('1y 4m')
      expect(p2pTenure.secondary).toBe('Since Aug 2025 · #1,900,000')

      const rpcNode = makeNode({ registeredHeight: null, lastPaidBlock: null })
      const rpcHistoryMap = new Map<string, MasternodeHistoryDto>([
        [rpcNode.proTxHash, {
          proTxHash: rpcNode.proTxHash,
          payouts: [],
          providerTransactions: [{
            txid: rpcNode.proTxHash,
            type: 'PROVIDER_REGISTRATION',
            blockHeight: 1_900_123,
            time: Math.floor(aug2025Ms / 1_000),
          }],
        }],
      ])
      const historyTenure = resolvePortfolioTenure({
        nodes: [rpcNode],
        stats: null,
        coreTransactions: [],
        tipHeight: 0,
        nowMs,
        historiesByProTxHash: rpcHistoryMap,
      })
      expect(historyTenure.status).toBe('ready')
      expect(historyTenure.primary).toBe('1y 4m')

      const rpcFallbackTenure = resolvePortfolioTenure({
        nodes: [rpcNode],
        stats: null,
        coreTransactions: [],
        tipHeight: 0,
        nowMs,
        fallbackRegistrationMs: aug2025Ms,
      })
      expect(rpcFallbackTenure.status).toBe('ready')
      expect(rpcFallbackTenure.primary).toBe('1y 4m')
      expect(rpcFallbackTenure.secondary).toBe('Since Aug 2025')
    })
  })

  describe('source guards', () => {
    it('replaces jargon copy and avoids identifier truncation in masternode files', () => {
      const files = [
        'src/renderer/src/constants/masternodeStats.ts',
        'src/renderer/src/constants/masternodeRegistration.ts',
        'src/renderer/src/constants/masternodeDetail.ts',
        'src/renderer/src/constants/masternodeNodes.ts',
        'src/renderer/src/constants/regularDissolve.ts',
        'src/renderer/src/constants/sharedDissolve.ts',
        'src/renderer/src/constants/sharedRegistration.ts',
        'src/renderer/src/components/pages/masternodes/overview/MasternodesOverview.tsx',
        'src/renderer/src/components/pages/masternodes/overview/PortfolioInsightsCard.tsx',
        'src/renderer/src/components/pages/masternodes/overview/PortfolioRewardsChart.tsx',
        'src/renderer/src/components/pages/masternodes/overview/YieldMixCard.tsx',
        'src/renderer/src/components/pages/dashboard/MasternodesCard.tsx',
      ]
      const forbidden = [
        'Payout cadence',
        'Holding tenure',
        'Resolving tenure',
        'Yield mix',
        'Select up collateral',
        'Shortfall needed',
        'Covers shortfall',
      ]
      for (const relativePath of files) {
        const content = readFileSync(resolve(process.cwd(), relativePath), 'utf8')
        for (const phrase of forbidden) {
          expect(content).not.toContain(phrase)
        }
        expect(content).not.toMatch(/\.slice\s*\(/)
      }

      const dashboardCard = readFileSync(
        resolve(process.cwd(), 'src/renderer/src/components/pages/dashboard/MasternodesCard.tsx'),
        'utf8',
      )
      expect(dashboardCard).toContain('grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4')
      expect(dashboardCard).toContain('MASTERNODE_DASHBOARD_CARD_COPY.projectedMonthly')
      expect(dashboardCard).toContain('MASTERNODE_DASHBOARD_CARD_COPY.nextPayout')
      expect(dashboardCard).toContain('summary.isWatchOnlyPortfolio')
    })
  })
})
