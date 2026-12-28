import {describe, expect, it} from 'vitest'
import {ShieldedService} from '../../src/main/src/services/platform/ShieldedService'
import {Preferences} from '../../src/main/src/preferences'
import {StartAssetLockFundingHandler} from '../../src/main/src/api/wallet/startAssetLockFunding'

function service(): ShieldedService {
  return new ShieldedService(
    null as never,
    null as never,
    null as never,
    null as never,
    null as never,
    null as never,
    null as never,
    {recordShieldedSend: async () => undefined} as never,
    Preferences.default(),
  )
}

describe('startAssetLockFunding shielded recipient validation', () => {
  it.each(['', '   '])('requires an explicit shielded recipient for %j', async recipient => {
    const handler = new StartAssetLockFundingHandler(null as never, service(), null as never)
    await expect(handler.handle(null as never, 'wallet-1', recipient, 10_000_000n, 'password', 'shielded'))
      .rejects.toThrow('Shielded recipient address is required')
  })
})
