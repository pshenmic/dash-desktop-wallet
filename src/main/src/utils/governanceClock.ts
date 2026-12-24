import {DUFFS_PER_DASH} from '../constants/chain'
import {
  CUTOFF_SOON_SECS,
  ETA_BLOCK_TENTHS,
  GOVERNANCE_PARAMS,
  PROPOSAL_PAYMENT_DATE_CHOICES,
  SUBSIDY_PARAMS,
} from '../constants/governance'
import type {GovernanceClockInfo, GovernanceParams, SuperblockDate} from '../types/Governance'
import type {Network} from '../types/Network'

export function nearestSuperblocks(params: GovernanceParams, height: number): [number, number] {
  const {superblockCycle: cycle, superblockStartHeight: start} = params
  const first = start + ((cycle - (start % cycle)) % cycle)
  if (height < first) return [0, first]
  const last = height - (height % cycle)
  return [last, last + cycle]
}

export function inMaturityWindow(params: GovernanceParams, height: number): boolean {
  return (height % params.superblockCycle) >= (params.superblockCycle - params.maturityWindow)
}

export function estimatedBlockTime(tipHeight: number, tipTime: number, targetHeight: number): number {
  const blocks = targetHeight - tipHeight
  const seconds = tipTime + Math.trunc((blocks * ETA_BLOCK_TENTHS) / 10)
  return Math.max(0, seconds)
}

function bitsToDifficulty(bits: number): number {
  let shift = (bits >>> 24) & 0xff
  let diff = 0x0000ffff / (bits & 0x00ffffff)
  while (shift < 29) {
    diff *= 256
    shift += 1
  }
  while (shift > 29) {
    diff /= 256
    shift -= 1
  }
  return diff
}

function superblockPartDuffs(network: Network, prevBits: number, prevHeight: number, v20: boolean): bigint {
  const sp = SUBSIDY_PARAMS[network]
  const diff = prevHeight <= 4500 && network === 'mainnet'
    ? 0x0000ffff / (prevBits & 0x00ffffff)
    : bitsToDifficulty(prevBits)

  let base: number
  if (v20) {
    base = 5
  } else if (prevHeight < 5465) {
    base = Math.min(500, Math.max(1, 1111 / (diff + 1) ** 2))
  } else if (prevHeight < 17000 || (diff <= 75 && prevHeight < 24000)) {
    base = Math.min(500, Math.max(25, 11111 / ((diff + 51) / 6) ** 2))
  } else {
    base = Math.min(25, Math.max(5, 2_222_222 / ((diff + 2600) / 9) ** 2))
  }

  let subsidy = BigInt(Math.trunc(base)) * DUFFS_PER_DASH
  for (let i = sp.halvingInterval; i <= prevHeight; i += sp.halvingInterval) {
    subsidy -= subsidy / 14n
  }

  if (prevHeight > sp.budgetPaymentsStart) {
    return subsidy / (v20 ? 5n : 10n)
  }
  return 0n
}

export function superblockBudgetDuffs(network: Network, height: number): bigint {
  const params = GOVERNANCE_PARAMS[network]
  if (height < params.superblockStartHeight || height % params.superblockCycle !== 0) {
    return 0n
  }
  const sp = SUBSIDY_PARAMS[network]
  const bits = sp.minDifficultyBits ?? 1
  const v20 = height >= sp.v20Height
  return superblockPartDuffs(network, bits, height - 1, v20) * BigInt(params.superblockCycle)
}

export function upcomingSuperblocks(
  network: Network,
  tipHeight: number,
  etaBase: number,
  count: number = PROPOSAL_PAYMENT_DATE_CHOICES,
): SuperblockDate[] {
  const params = GOVERNANCE_PARAMS[network]
  const [, next] = nearestSuperblocks(params, tipHeight)
  const soonWindow = CUTOFF_SOON_SECS[network]
  const list: SuperblockDate[] = []
  for (let i = 0; i < count; i++) {
    const height = next + i * params.superblockCycle
    const votingCutoffHeight = height - params.maturityWindow
    const estimatedTime = estimatedBlockTime(tipHeight, etaBase, height)
    const votingCutoffEstimate = estimatedBlockTime(tipHeight, etaBase, votingCutoffHeight)
    const cutoffSoon = (votingCutoffEstimate - etaBase) <= soonWindow
    list.push({
      height,
      estimatedTime,
      votingCutoffHeight,
      votingCutoffEstimate,
      cutoffSoon,
      budgetDuffs: superblockBudgetDuffs(network, height),
    })
  }
  return list
}

export function computeGovernanceClock(
  network: Network,
  tipHeight: number,
  etaBase: number,
  committedDuffs: bigint = 0n,
  passingCount: number = 0,
): GovernanceClockInfo {
  const params = GOVERNANCE_PARAMS[network]
  const [lastSuperblock, nextSuperblock] = nearestSuperblocks(params, tipHeight)
  const cycleStart = lastSuperblock === 0
    ? Math.max(0, nextSuperblock - params.superblockCycle)
    : lastSuperblock
  const elapsed = Math.max(0, tipHeight - cycleStart)
  const cycleProgress = Math.min(1, Math.max(0, elapsed / params.superblockCycle))
  const votingCutoffHeight = nextSuperblock - params.maturityWindow
  const votingCutoffEstimate = estimatedBlockTime(tipHeight, etaBase, votingCutoffHeight)
  const superblockEta = estimatedBlockTime(tipHeight, etaBase, nextSuperblock)
  const budgetDuffs = superblockBudgetDuffs(network, nextSuperblock)
  const committed = committedDuffs > 0n ? committedDuffs : 0n
  const availableDuffs = budgetDuffs > committed ? budgetDuffs - committed : 0n

  return {
    network,
    tipHeight,
    tipTime: etaBase,
    superblockCycle: params.superblockCycle,
    maturityWindow: params.maturityWindow,
    cycleProgress,
    lastSuperblock,
    nextSuperblock,
    blocksToSuperblock: Math.max(0, nextSuperblock - tipHeight),
    superblockEta,
    votingCutoffHeight,
    votingCutoffEstimate,
    votingOpen: tipHeight < votingCutoffHeight,
    budgetDuffs,
    committedDuffs: committed,
    availableDuffs,
    passingCount,
    upcomingSuperblocks: upcomingSuperblocks(network, tipHeight, etaBase),
  }
}
