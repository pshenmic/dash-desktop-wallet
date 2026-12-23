import {describe, expect, it} from 'vitest'
import type {Transaction} from '../../src/main/src/types/Transaction'
import {computeMasternodeStats} from '../../src/main/src/utils/masternodeStats'

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0)
const DASH = 100_000_000n
const snapshot = {
  total: 3008,
  regular: 2642,
  evo: 366,
  regularEnabled: 1779,
  evoEnabled: 357,
  blockTimeMs: 156_105,
  masternodeRewardDuffs: 123_548_343n,
  platformRewardDuffs: 46_231_323n,
}

const tx = (
  fields: Partial<Pick<Transaction, 'type' | 'direction' | 'transferAmount' | 'date' | 'blockHeight'>>,
): Pick<Transaction, 'type' | 'direction' | 'transferAmount' | 'date' | 'blockHeight'> => ({
  type: 'COINBASE',
  direction: 1,
  transferAmount: DASH,
  date: new Date(NOW),
  blockHeight: 2_593_600,
  ...fields,
})

describe('masternode statistics', () => {
  it('counts nodes and derives payout estimates from the network snapshot', () => {
    const stats = computeMasternodeStats(snapshot, [])

    expect(stats).toMatchObject({
      total: 3008, regular: 2642, evo: 366, enabled: 2136, banned: 872,
      payoutIntervalBlocks: 2136,
    })
    expect(stats.payoutIntervalSeconds).toBeCloseTo(333_440.28)
    expect(stats.regularApyPercent).toBeCloseTo(7.312462, 5)
    expect(stats.evoApyPercent).toBeCloseTo(8.368419, 5)
  })

  it('summarizes incoming coinbase rewards in the wallet history', () => {
    const stats = computeMasternodeStats(snapshot, [
      tx({transferAmount: 100n * DASH, date: new Date(NOW - 5 * 86_400_000), blockHeight: 2_590_000}),
      tx({transferAmount: 25n * DASH, date: new Date(NOW - 3_600_000), blockHeight: 2_593_500}),
      tx({direction: -1, transferAmount: 100n * DASH}),
      tx({type: 'CLASSIC', transferAmount: 10n * DASH}),
    ])

    expect(stats).toMatchObject({
      walletRewardsDuffs: 125n * DASH,
      walletRewardCount: 2,
      walletLastRewardTime: Math.floor((NOW - 3_600_000) / 1000),
      walletLastRewardBlock: 2_593_500,
    })
  })

  it('leaves estimates empty when the network has no enabled nodes', () => {
    const stats = computeMasternodeStats({
      total: 3, regular: 1, evo: 2, regularEnabled: 0, evoEnabled: 0,
      blockTimeMs: 156_105, masternodeRewardDuffs: 123_548_343n, platformRewardDuffs: 46_231_323n,
    }, [])

    expect(stats).toMatchObject({
      total: 3, enabled: 0, banned: 3,
      regularApyPercent: null, evoApyPercent: null, payoutIntervalBlocks: null, payoutIntervalSeconds: null,
      walletRewardsDuffs: 0n, walletRewardCount: 0,
    })
  })
})
