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

// Coinbase output 0 is the miner reward; the rest carry masternode payouts,
// with the Platform share as the OP_RETURN output.
export function chainStatsFromBlock(block: Block, blockTimeMs: number | null): MasternodeChainStats {
  const outputs = block.txs[0]?.outputs ?? []
  if (outputs.length < 2) return {...EMPTY_CHAIN_STATS, blockTimeMs}
  let masternodeRewardDuffs = 0n
  let platformRewardDuffs = 0n
  for (const output of outputs.slice(1)) {
    masternodeRewardDuffs += output.satoshis
    if (output.script.ASMString() === 'OP_RETURN') platformRewardDuffs += output.satoshis
  }
  return {blockTimeMs, masternodeRewardDuffs, platformRewardDuffs}
}
