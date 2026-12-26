import {MASTERNODE_COLLATERAL_DUFFS} from '../constants/chain'
import type {MasternodeNetworkSnapshot, MasternodeStats} from '../types/Masternode'
import type {Transaction} from '../types/Transaction'

type RewardTransaction = Pick<Transaction, 'type' | 'direction' | 'transferAmount' | 'date' | 'blockHeight'>

export function computeMasternodeStats(
  snapshot: MasternodeNetworkSnapshot,
  transactions: RewardTransaction[],
): MasternodeStats {
  const enabled = snapshot.regularEnabled + snapshot.evoEnabled
  const blockSeconds = snapshot.blockTimeMs != null && snapshot.blockTimeMs > 0 ? snapshot.blockTimeMs / 1000 : null
  const blocksPerYear = blockSeconds == null ? null : 365 * 24 * 60 * 60 / blockSeconds
  const coreReward = snapshot.masternodeRewardDuffs != null && snapshot.platformRewardDuffs != null
    ? snapshot.masternodeRewardDuffs - snapshot.platformRewardDuffs
    : null
  const regularAnnual = coreReward != null && blocksPerYear != null && enabled > 0 && snapshot.regular > 0
    ? Number(coreReward) * blocksPerYear / enabled
    : null
  const evoAnnual = regularAnnual != null && blocksPerYear != null && snapshot.platformRewardDuffs != null && snapshot.evoEnabled > 0
    ? regularAnnual + Number(snapshot.platformRewardDuffs) * blocksPerYear / snapshot.evoEnabled
    : null
  const apy = (annual: number | null, collateral: bigint): number | null =>
    annual == null ? null : annual / Number(collateral) * 100

  let rewardsDuffs = 0n
  let rewardCount = 0
  let lastRewardTime: number | null = null
  let lastRewardBlock: number | null = null
  for (const tx of transactions) {
    if (tx.type !== 'COINBASE' || tx.direction !== 1 || tx.transferAmount <= 0n) continue
    rewardsDuffs += tx.transferAmount
    rewardCount++
    const time = tx.date.getTime()
    if (lastRewardTime == null || time > lastRewardTime) {
      lastRewardTime = time
      lastRewardBlock = tx.blockHeight > 0 ? tx.blockHeight : null
    }
  }

  return {
    total: snapshot.total,
    regular: snapshot.regular,
    evo: snapshot.evo,
    enabled,
    banned: snapshot.total - enabled,
    regularApyPercent: apy(regularAnnual, MASTERNODE_COLLATERAL_DUFFS.Regular),
    evoApyPercent: apy(evoAnnual, MASTERNODE_COLLATERAL_DUFFS.Evo),
    payoutIntervalBlocks: enabled > 0 ? enabled : null,
    payoutIntervalSeconds: enabled > 0 && blockSeconds != null ? enabled * blockSeconds : null,
    walletRewardsDuffs: rewardsDuffs,
    walletRewardCount: rewardCount,
    walletLastRewardTime: lastRewardTime == null ? null : Math.floor(lastRewardTime / 1000),
    walletLastRewardBlock: lastRewardBlock,
  }
}
