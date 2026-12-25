import {describe, expect, it} from 'vitest'
import type {Block} from 'dash-core-sdk'
import {Script} from 'dash-core-sdk'
import {blockTimeMsFromHeaders, chainStatsFromBlock} from '../../src/main/p2p/utils/chainStats'

const header = (time: number): Uint8Array => {
  const raw = new Uint8Array(80)
  new DataView(raw.buffer).setUint32(68, time, true)
  return raw
}

describe('p2p chain stats', () => {
  it('reads block pace and coinbase payouts without protocol constants', () => {
    expect(blockTimeMsFromHeaders([header(1_000)])).toBeNull()
    expect(blockTimeMsFromHeaders([header(1_000), header(1_100), header(1_200), header(1_300)])).toBe(100_000)

    const opReturn = new Script()
    opReturn.pushOpCode('OP_RETURN')
    const block = {
      txs: [{
        outputs: [
          {satoshis: 41_094_511n, script: new Script()},
          {satoshis: 46_231_323n, script: opReturn},
          {satoshis: 77_052_207n, script: new Script()},
        ],
      }],
    } as unknown as Block

    expect(chainStatsFromBlock(block, 156_105)).toEqual({
      blockTimeMs: 156_105,
      masternodeRewardDuffs: 123_283_530n,
      platformRewardDuffs: 46_231_323n,
    })

    const minerLast = {
      txs: [{
        outputs: [
          {satoshis: 46_231_323n, script: opReturn},
          {satoshis: 77_052_207n, script: new Script()},
          {satoshis: 41_094_511n, script: new Script()},
        ],
      }],
    } as unknown as Block
    expect(chainStatsFromBlock(minerLast, 156_105)).toEqual({
      blockTimeMs: 156_105,
      masternodeRewardDuffs: 123_283_530n,
      platformRewardDuffs: 46_231_323n,
    })
  })
})
