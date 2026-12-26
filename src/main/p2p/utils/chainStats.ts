import type {Block} from 'dash-core-sdk'
import type {MasternodeChainStats} from '../../src/types/Masternode'

export const EMPTY_CHAIN_STATS: MasternodeChainStats = {
  blockTimeMs: null,
  masternodeRewardDuffs: null,
  platformRewardDuffs: null,
}

export function blockTimeMsFromHeaders(headers: Uint8Array[]): number | null {
  if (headers.length < 2) return null
  const time = (raw: Uint8Array): number => new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(68, true)
  return Math.floor((time(headers[headers.length - 1]!) - time(headers[0]!)) * 1000 / (headers.length - 1))
}

// Coinbase outputs are the miner reward, the Platform OP_RETURN share and the
// masternode payout(s). Miners may put the miner output first or last.
export function chainStatsFromBlock(block: Block, blockTimeMs: number | null): MasternodeChainStats {
  const outputs = block.txs[0]?.outputs ?? []
  if (outputs.length < 2) return {...EMPTY_CHAIN_STATS, blockTimeMs}

  // When an OP_RETURN leads, the miner reward is last; otherwise it is first.
  const minerLast = outputs[0]!.script.ASMString() === 'OP_RETURN'
  const payoutStart = minerLast ? 0 : 1
  const payoutEnd = minerLast ? outputs.length - 1 : outputs.length

  let platformRewardDuffs = 0n
  let masternodeRewardDuffs = 0n
  for (let i = payoutStart; i < payoutEnd; i++) {
    const output = outputs[i]!
    if (output.script.ASMString() === 'OP_RETURN') platformRewardDuffs += output.satoshis
    else masternodeRewardDuffs += output.satoshis
  }
  // The reported masternode reward includes the Platform share.
  masternodeRewardDuffs += platformRewardDuffs

  return {blockTimeMs, masternodeRewardDuffs, platformRewardDuffs}
}
