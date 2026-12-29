import {describe, expect, it} from 'vitest'
import {StartAssetLockFundingHandler} from '../../src/main/src/api/wallet/startAssetLockFunding'

describe('startAssetLockFunding shielded recipient validation', () => {
  it.each(['', '   '])('requires an explicit shielded recipient for %j', async recipient => {
    const handler = new StartAssetLockFundingHandler(null as never)
    await expect(handler.handle(null as never, 'wallet-1', recipient, 10_000_000n, 'password', 'shielded'))
      .rejects.toThrow('Shielded recipient address is required')
  })
})
