import { ThemeProvider } from 'dash-ui-kit/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MasternodeDto, MasternodeHistoryDto, MasternodeStatsDto, OwnedMasternodeShareDto } from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import {
  NODE_HISTORY_BADGE_CLASSES,
  NODE_HISTORY_PAGE_SIZE,
  NODE_HISTORY_PERIOD_DAYS,
  NODE_HISTORY_PERIOD_OPTIONS,
  NODE_KPI_COPY,
  SECONDS_PER_DAY,
} from '@renderer/constants/masternodeDetail'
import { windowList } from '@renderer/utils/listWindow'

vi.mock('@renderer/hooks/useBalanceVisibility', () => ({
  useBalanceVisibility: () => ({ isBalanceVisible: true }),
}))
vi.stubGlobal('React', React)

import NodeHistorySection from '@renderer/components/pages/masternodes/nodes/detail/NodeHistorySection'
import {
  buildCumulativeYieldData,
  buildPayoutChartData,
  buildZeroBasedChartScale,
  combineNodeHistoryItems,
  filterHistoryByPeriod,
  filterNodeHistoryItems,
  formatApyPercent,
  formatPayoutCadence,
  formatYieldPercent,
  importedKeysForRole,
  inlineRemoveKeyTooltip,
  nodeCollateralBasisDuffs,
  nodeHistoryBadgeClass,
  nodeHistoryFilterCounts,
  providerTxTypeLabel,
  resolveLastPayout,
  sumPayoutsDuffs,
  tierApyPercent,
} from '@renderer/utils/masternodeDetail'

function dash(amount: number): bigint {
  return BigInt(amount) * DUFFS_PER_DASH
}

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'XcolAddr',
    serviceAddress: '1.2.3.4:9999',
    countryCode: 'US',
    payeeAddress: 'XpayAddr',
    ownerAddress: 'XownAddr',
    votingAddress: 'XvteAddr',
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
    lastPaidTime: 1_750_000_000,
    registeredHeight: 1_900_000,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

function makeShare(overrides: Partial<OwnedMasternodeShareDto> = {}): OwnedMasternodeShareDto {
  return {
    ownerAddress: 'Xshare1',
    amountDuffs: dash(250),
    keyIndex: null,
    imported: false,
    canSign: false,
    ...overrides,
  }
}

function makeStats(overrides: Partial<MasternodeStatsDto> = {}): MasternodeStatsDto {
  return {
    total: 4000,
    regular: 3600,
    evo: 400,
    enabled: 3900,
    banned: 100,
    regularApyPercent: 6.25,
    evoApyPercent: 7.84,
    payoutIntervalBlocks: 3800,
    payoutIntervalSeconds: 604_800,
    walletRewardsDuffs: dash(12),
    walletRewardCount: 4,
    walletLastRewardTime: 1_750_000_000,
    walletLastRewardBlock: 2_000_000,
    ...overrides,
  }
}

function makeHistory(overrides: Partial<MasternodeHistoryDto> = {}): MasternodeHistoryDto {
  return {
    proTxHash: 'a'.repeat(64),
    payouts: [
      { txid: 'p1', blockHeight: 100, time: 1_740_000_000, amountDuffs: dash(1) },
      { txid: 'p2', blockHeight: 200, time: 1_745_000_000, amountDuffs: dash(2) },
      { txid: 'p3', blockHeight: 300, time: 1_750_000_000, amountDuffs: 150_000_000n },
    ],
    providerTransactions: [
      { txid: 'tx1', type: 'PROVIDER_REGISTRATION', blockHeight: 50, time: 1_735_000_000 },
      { txid: 'tx2', type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 250, time: 1_747_000_000 },
    ],
    ...overrides,
  }
}

describe('providerTxTypeLabel', () => {
  it('maps known Dash provider transaction types to compact labels', () => {
    expect(providerTxTypeLabel('PROVIDER_REGISTRATION')).toBe('ProRegTx')
    expect(providerTxTypeLabel('PROVIDER_UPDATE_REGISTRAR')).toBe('ProUpRegTx')
    expect(providerTxTypeLabel('PROVIDER_UPDATE_SERVICE')).toBe('ProUpServTx')
    expect(providerTxTypeLabel('PROVIDER_UPDATE_REVOKE')).toBe('ProUpRevTx')
    expect(providerTxTypeLabel('PROVIDER_DISSOLVE')).toBe('ProDisTx')
    expect(providerTxTypeLabel(' provider_dissolve ')).toBe('ProDisTx')
    expect(providerTxTypeLabel(' provider_update_service ')).toBe('ProUpServTx')
    expect(nodeHistoryBadgeClass({ kind: 'lifecycle', type: 'PROVIDER_DISSOLVE' })).toBe(NODE_HISTORY_BADGE_CLASSES.PROVIDER_DISSOLVE)
  })

  it('falls back to raw type for unknown values', () => {
    expect(providerTxTypeLabel('CUSTOM_TX')).toBe('CUSTOM_TX')
  })
})

describe('resolveLastPayout', () => {
  it('prefers node fields when present', () => {
    const node = makeNode({ lastPaidBlock: 500, lastPaidTime: 1_760_000_000 })
    const result = resolveLastPayout(node, makeHistory())
    expect(result).toEqual({
      time: 1_760_000_000,
      blockHeight: 500,
      source: 'node',
    })
  })

  it('falls back to newest history payout when node fields are null (P2P mode)', () => {
    const node = makeNode({ lastPaidBlock: null, lastPaidTime: null })
    const result = resolveLastPayout(node, makeHistory())
    expect(result).toEqual({
      time: 1_750_000_000,
      blockHeight: 300,
      source: 'history',
    })
  })

  it('falls back to history when node fields are zero', () => {
    const node = makeNode({ lastPaidBlock: 0, lastPaidTime: 0 })
    const result = resolveLastPayout(node, makeHistory())
    expect(result).toEqual({
      time: 1_750_000_000,
      blockHeight: 300,
      source: 'history',
    })
  })

  it('fills missing node time from newest history payout only when block height matches', () => {
    const matching = makeNode({ lastPaidBlock: 300, lastPaidTime: null })
    expect(resolveLastPayout(matching, makeHistory())).toEqual({
      time: 1_750_000_000,
      blockHeight: 300,
      source: 'node',
    })

    const mismatched = makeNode({ lastPaidBlock: 350, lastPaidTime: null })
    expect(resolveLastPayout(mismatched, makeHistory())).toEqual({
      time: null,
      blockHeight: 350,
      source: 'node',
    })
  })

  it('fills missing node block from newest history payout only when time matches', () => {
    const matching = makeNode({ lastPaidBlock: null, lastPaidTime: 1_750_000_000 })
    expect(resolveLastPayout(matching, makeHistory())).toEqual({
      time: 1_750_000_000,
      blockHeight: 300,
      source: 'node',
    })

    const mismatched = makeNode({ lastPaidBlock: null, lastPaidTime: 1_760_000_000 })
    expect(resolveLastPayout(mismatched, makeHistory())).toEqual({
      time: 1_760_000_000,
      blockHeight: null,
      source: 'node',
    })
  })

  it('returns none when neither node nor history has payouts', () => {
    const node = makeNode({ lastPaidBlock: null, lastPaidTime: null })
    expect(resolveLastPayout(node, null)).toEqual({ time: null, blockHeight: null, source: 'none' })
    expect(resolveLastPayout(node, makeHistory({ payouts: [] }))).toEqual({ time: null, blockHeight: null, source: 'none' })
  })
})

describe('filterHistoryByPeriod', () => {
  const nowSec = 1_750_000_000
  const nowMs = nowSec * 1000
  const history = makeHistory({
    payouts: [
      { txid: 'old', blockHeight: 10, time: nowSec - 120 * SECONDS_PER_DAY, amountDuffs: dash(1) },
      { txid: 'mid', blockHeight: 20, time: nowSec - 45 * SECONDS_PER_DAY, amountDuffs: dash(2) },
      { txid: 'recent', blockHeight: 30, time: nowSec - 5 * SECONDS_PER_DAY, amountDuffs: dash(3) },
    ],
    providerTransactions: [
      { txid: 'tx-old', type: 'PROVIDER_REGISTRATION', blockHeight: 1, time: nowSec - 120 * SECONDS_PER_DAY },
      { txid: 'tx-recent', type: 'PROVIDER_UPDATE_SERVICE', blockHeight: 25, time: nowSec - 10 * SECONDS_PER_DAY },
    ],
  })

  it('returns null for null history', () => {
    expect(filterHistoryByPeriod(null, '30d', nowMs)).toBeNull()
  })

  it('keeps only entries within 30 days', () => {
    const result = filterHistoryByPeriod(history, '30d', nowMs)!
    expect(result.payouts.map(p => p.txid)).toEqual(['recent'])
    expect(result.providerTransactions.map(t => t.txid)).toEqual(['tx-recent'])
  })

  it('keeps entries within 60 UTC calendar days', () => {
    const result = filterHistoryByPeriod(history, '60d', nowMs)!
    expect(result.payouts.map(p => p.txid)).toEqual(['mid', 'recent'])
    expect(result.providerTransactions.map(t => t.txid)).toEqual(['tx-recent'])
    expect(NODE_HISTORY_PERIOD_DAYS).toEqual({ '30d': 30, '60d': 60 })
    expect(NODE_HISTORY_PERIOD_OPTIONS).toEqual([
      { value: '30d', label: '30 days' },
      { value: '60d', label: '60 days' },
      { value: 'all', label: 'All' },
    ])
  })

  it('returns all entries for all period', () => {
    const result = filterHistoryByPeriod(history, 'all', nowMs)!
    expect(result.payouts).toHaveLength(3)
    expect(result.providerTransactions).toHaveLength(2)
  })
})

describe('nodeCollateralBasisDuffs', () => {
  it('returns solo collateral based on node tier', () => {
    expect(nodeCollateralBasisDuffs(makeNode({ type: 'Regular' }))).toBe(dash(1000))
    expect(nodeCollateralBasisDuffs(makeNode({ type: 'Evo' }))).toBe(dash(4000))
    expect(nodeCollateralBasisDuffs(makeNode({ type: 'Unknown' }))).toBe(0n)
  })

  it('prefers owned share collateral for shared nodes when > 0', () => {
    const node = makeNode({
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'Xmine', amountDuffs: dash(250), keyIndex: 1 }),
        makeShare({ ownerAddress: 'Xother', amountDuffs: dash(750) }),
      ],
    })
    expect(nodeCollateralBasisDuffs(node)).toBe(dash(250))
  })

  it('falls back to total shared collateral when no owned shares are present', () => {
    const node = makeNode({
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'Xa', amountDuffs: dash(400) }),
        makeShare({ ownerAddress: 'Xb', amountDuffs: dash(600) }),
      ],
    })
    expect(nodeCollateralBasisDuffs(node)).toBe(dash(1000))
  })
})

describe('buildPayoutChartData', () => {
  it('handles empty payouts cleanly', () => {
    expect(buildPayoutChartData([])).toEqual({
      points: [],
      maxDuffs: 0n,
      totalDuffs: 0n,
      averageDuffs: 0n,
      ticks: [0n],
    })
  })

  it('sorts ascending and computes total, average, and ticks', () => {
    const data = buildPayoutChartData([
      { txid: 'p3', blockHeight: 300, time: 30, amountDuffs: dash(3) },
      { txid: 'p1', blockHeight: 100, time: 10, amountDuffs: dash(1) },
      { txid: 'p2', blockHeight: 200, time: 20, amountDuffs: dash(2) },
    ])
    expect(data.points.map(p => p.txid)).toEqual(['p1', 'p2', 'p3'])
    expect(data.points.every(p => p.count === 1)).toBe(true)
    expect(data.totalDuffs).toBe(dash(6))
    expect(data.averageDuffs).toBe(dash(2))
    expect(data.maxDuffs).toBeGreaterThanOrEqual(dash(3))
    expect(data.ticks.at(-1)).toBe(0n)
  })

  it('fills 30 and 60 daily UTC slots with 0-payout days and averages by actual payout count', () => {
    const nowMs = Date.parse('2026-12-26T12:00:00Z')
    const payouts = [
      { txid: 'p1', blockHeight: 100, time: Math.floor(Date.parse('2026-12-20T08:00:00Z') / 1000), amountDuffs: dash(1) },
      { txid: 'p2', blockHeight: 101, time: Math.floor(Date.parse('2026-12-20T18:00:00Z') / 1000), amountDuffs: dash(3) },
    ]

    const data30d = buildPayoutChartData(payouts, { period: '30d', nowMs })
    expect(data30d.points).toHaveLength(30)
    expect(data30d.totalDuffs).toBe(dash(4))
    expect(data30d.averageDuffs).toBe(dash(2))
    const dec20 = data30d.points.find(p => p.txid === 'p2')
    expect(dec20).toMatchObject({ blockHeight: 101, amountDuffs: dash(4), count: 2 })
    expect(data30d.points.filter(p => p.amountDuffs === 0n)).toHaveLength(29)
    expect(data30d.points.find(p => p.amountDuffs === 0n)).toMatchObject({ txid: '', blockHeight: 0, count: 0 })

    const data60d = buildPayoutChartData(payouts, { period: '60d', nowMs })
    expect(data60d.points).toHaveLength(60)
    expect(data60d.averageDuffs).toBe(dash(2))
    expect(data60d.points.filter(p => p.amountDuffs > 0n)).toHaveLength(1)

    const dataAll = buildPayoutChartData(payouts, { period: 'all', nowMs })
    expect(dataAll.points).toHaveLength(2)
    expect(dataAll.points.every(p => p.amountDuffs > 0n)).toBe(true)

    expect(buildPayoutChartData([], { period: '30d', nowMs }).points).toEqual([])
  })
})

describe('buildCumulativeYieldData', () => {
  it('accumulates earnings and computes yield percent relative to collateral', () => {
    const data = buildCumulativeYieldData([
      { txid: 'p2', blockHeight: 200, time: 20, amountDuffs: dash(15) },
      { txid: 'p1', blockHeight: 100, time: 10, amountDuffs: dash(10) },
    ], dash(1000))
    expect(data.points.map(p => p.cumulativeDuffs)).toEqual([dash(10), dash(25)])
    expect(data.points.map(p => p.yieldPercent)).toEqual([1, 2.5])
    expect(data.totalDuffs).toBe(dash(25))
    expect(data.totalYieldPercent).toBe(2.5)
  })

  it('carries cumulative totals flat across empty days in 30d and 60d periods', () => {
    const nowMs = Date.parse('2026-12-26T12:00:00Z')
    const payouts = [
      { txid: 'p1', blockHeight: 100, time: Math.floor(Date.parse('2026-12-20T08:00:00Z') / 1000), amountDuffs: dash(10) },
      { txid: 'p2', blockHeight: 101, time: Math.floor(Date.parse('2026-12-24T08:00:00Z') / 1000), amountDuffs: dash(15) },
    ]
    const data30d = buildCumulativeYieldData(payouts, dash(1000), { period: '30d', nowMs })
    expect(data30d.points).toHaveLength(30)
    expect(data30d.points[0]).toMatchObject({ cumulativeDuffs: 0n, yieldPercent: 0, blockHeight: 0, count: 0 })
    const dec21 = data30d.points[24]
    expect(dec21).toMatchObject({ cumulativeDuffs: dash(10), yieldPercent: 1, blockHeight: 0, count: 0, amountDuffs: 0n })
    expect(data30d.points.at(-1)).toMatchObject({ cumulativeDuffs: dash(25), yieldPercent: 2.5, blockHeight: 0, count: 0 })
    expect(data30d.totalDuffs).toBe(dash(25))
    expect(data30d.totalYieldPercent).toBe(2.5)

    const data60d = buildCumulativeYieldData(payouts, dash(1000), { period: '60d', nowMs })
    expect(data60d.points).toHaveLength(60)
    expect(data60d.points.at(-1)?.cumulativeDuffs).toBe(dash(25))

    const dataAll = buildCumulativeYieldData(payouts, dash(1000), { period: 'all', nowMs })
    expect(dataAll.points).toHaveLength(2)

    expect(buildCumulativeYieldData([], dash(1000), { period: '30d', nowMs }).points).toEqual([])
  })

  it('returns 0% yield when collateral basis is zero', () => {
    const data = buildCumulativeYieldData([
      { txid: 'p1', blockHeight: 100, time: 10, amountDuffs: dash(1) },
    ], 0n)
    expect(data.totalYieldPercent).toBe(0)
  })
})

describe('combineNodeHistoryItems & filters', () => {
  it('combines payouts and lifecycle transactions newest-first', () => {
    const combined = combineNodeHistoryItems(makeHistory())
    expect(combined.map(item => item.txid)).toEqual(['p3', 'tx2', 'p2', 'p1', 'tx1'])
    expect(combined[0]).toMatchObject({ kind: 'payout', badgeLabel: 'Payout' })
    expect(combined[1]).toMatchObject({ kind: 'lifecycle', badgeLabel: 'ProUpServTx' })
    expect(combined[4]).toMatchObject({ kind: 'lifecycle', badgeLabel: 'ProRegTx' })
  })

  it('counts and filters items accurately', () => {
    const combined = combineNodeHistoryItems(makeHistory())
    expect(nodeHistoryFilterCounts(combined)).toEqual({ all: 5, payouts: 3, lifecycle: 2 })
    expect(filterNodeHistoryItems(combined, 'payouts')).toHaveLength(3)
    expect(filterNodeHistoryItems(combined, 'lifecycle')).toHaveLength(2)
    expect(filterNodeHistoryItems(combined, 'all')).toHaveLength(5)
  })

  it('returns empty array for null history', () => {
    expect(combineNodeHistoryItems(null)).toEqual([])
  })
})

describe('KPI and key helpers', () => {
  it('sums payout duffs and handles null', () => {
    expect(sumPayoutsDuffs(null)).toBe(0n)
    expect(sumPayoutsDuffs(makeHistory())).toBe(450_000_000n)
  })

  it('selects tier-appropriate APY and formats values', () => {
    const stats = makeStats()
    expect(tierApyPercent(makeNode({ type: 'Regular' }), stats)).toBe(6.25)
    expect(tierApyPercent(makeNode({ type: 'Evo' }), stats)).toBe(7.84)
    expect(tierApyPercent(makeNode({ type: 'Unknown' }), stats)).toBeNull()
    expect(tierApyPercent(makeNode({ type: 'Regular' }), null)).toBeNull()
    expect(formatApyPercent(6.25)).toBe('6.25%')
    expect(formatApyPercent(null)).toBe('—')
    expect(formatYieldPercent(0)).toBe('0%')
    expect(formatYieldPercent(0.005)).toBe('<0.01%')
    expect(formatYieldPercent(1.234)).toBe('1.23%')
  })

  it('formats payout cadence', () => {
    expect(NODE_KPI_COPY.cadencePrefix).toBe('Payout every')
    expect(formatPayoutCadence(null)).toBeNull()
    expect(formatPayoutCadence(0)).toBeNull()
    expect(formatPayoutCadence(604_800)).toBe('~7.0 days')
    expect(formatPayoutCadence(18_000)).toBe('~5.0 hrs')
    expect(formatPayoutCadence(900)).toBe('~15 min')
    expect(`${NODE_KPI_COPY.cadencePrefix} ${formatPayoutCadence(604_800)}`).toBe('Payout every ~7.0 days')
    expect(`${NODE_KPI_COPY.cadencePrefix} ${formatPayoutCadence(18_000)}`).toBe('Payout every ~5.0 hrs')
  })

  it('filters imported keys by role and builds tooltip text', () => {
    const keys = [
      { role: 'owner' as const, publicKey: 'Xowner', hasPrivateKey: true },
      { role: 'voting' as const, publicKey: 'Xvote', hasPrivateKey: false },
    ]
    expect(importedKeysForRole(keys, 'voting')).toEqual([keys[1]])
    expect(inlineRemoveKeyTooltip('operator')).toBe('Remove imported operator key')
  })

  it('builds zero-based chart scale safely for zero max', () => {
    const scale = buildZeroBasedChartScale(0n)
    expect(scale.min).toBe(0n)
    expect(scale.max).toBe(DUFFS_PER_DASH)
    expect(scale.ticks.at(-1)).toBe(0n)
  })
})

describe('NodeHistorySection progressive loading', () => {
  const makeLargeHistory = (count: number): MasternodeHistoryDto => ({
    proTxHash: 'a'.repeat(64),
    payouts: Array.from({ length: count }, (_, idx) => {
      const hexIndex = idx.toString(16).padStart(4, '0')
      return {
        txid: `${hexIndex}${'e'.repeat(60)}`,
        blockHeight: 1000 + idx,
        time: 1_750_000_000 + idx * 600,
        amountDuffs: dash(1),
      }
    }),
    providerTransactions: [
      {
        txid: `${'f'.repeat(60)}0001`,
        type: 'PROVIDER_REGISTRATION',
        blockHeight: 900,
        time: 1_749_900_000,
      },
    ],
  })

  it('windows combined history items using NODE_HISTORY_PAGE_SIZE', () => {
    const history = makeLargeHistory(NODE_HISTORY_PAGE_SIZE + 5)
    const combined = combineNodeHistoryItems(history)
    expect(NODE_HISTORY_PAGE_SIZE).toBe(20)
    expect(combined).toHaveLength(NODE_HISTORY_PAGE_SIZE + 6)

    const page1 = windowList(combined, NODE_HISTORY_PAGE_SIZE)
    expect(page1.items).toHaveLength(NODE_HISTORY_PAGE_SIZE)
    expect(page1.hasMore).toBe(true)
    expect(page1.remaining).toBe(6)

    const page2 = windowList(combined, NODE_HISTORY_PAGE_SIZE * 2)
    expect(page2.items).toHaveLength(NODE_HISTORY_PAGE_SIZE + 6)
    expect(page2.hasMore).toBe(false)
    expect(page2.remaining).toBe(0)

    const filteredLifecycle = filterNodeHistoryItems(combined, 'lifecycle')
    const lifecycleWindow = windowList(filteredLifecycle, NODE_HISTORY_PAGE_SIZE)
    expect(lifecycleWindow.items).toHaveLength(1)
    expect(lifecycleWindow.hasMore).toBe(false)
  })

  it('renders only the first NODE_HISTORY_PAGE_SIZE rows, Show more button, and full untruncated txids', () => {
    const history = makeLargeHistory(NODE_HISTORY_PAGE_SIZE + 5)
    const combined = combineNodeHistoryItems(history)
    const markup = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(NodeHistorySection, {
          history,
          loading: false,
          network: 'testnet',
        }),
      }),
    )

    expect(markup).toContain(combined[0].txid)
    expect(markup).toContain(combined[NODE_HISTORY_PAGE_SIZE - 1].txid)
    expect(markup).not.toContain(combined[NODE_HISTORY_PAGE_SIZE].txid)
    expect(markup).toContain('Show more · 6')
  })
})
