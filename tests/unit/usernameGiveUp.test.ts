import {describe, it, expect, vi} from 'vitest'

const stub = vi.hoisted(() => ({signingKey: vi.fn()}))

vi.mock('../../src/main/platform/operations/identity/signingKey', () => ({signingKey: stub.signingKey}))

import {usernameDelete} from '../../src/main/platform/operations/username/delete'
import {usernameTombstone} from '../../src/main/platform/operations/username/tombstone'
import {OperationContext} from '../../src/main/platform/operations/types'

const IDENTIFIER = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'
const SEED = new Uint8Array(64)
const KEY = {privateKey: 'private-key', publicKey: 'public-key'}

function context() {
  const sdk = {
    names: {
      deleteName: vi.fn().mockResolvedValue('deleted-id'),
      tombstoneName: vi.fn().mockResolvedValue({documentTypeName: 'tombstone'}),
    },
  }
  const progress = vi.fn()
  const ctx = {sdk, network: 'testnet', progress} as unknown as OperationContext
  return {sdk, progress, ctx}
}

describe('giving up a username', () => {
  it('signs a delete with the identity authentication high key and broadcasts', async () => {
    stub.signingKey.mockResolvedValue(KEY)
    const {sdk, progress, ctx} = context()

    await usernameDelete({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx)

    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    expect(progress).toHaveBeenCalledWith('broadcasting', 0, 0)
    expect(sdk.names.deleteName).toHaveBeenCalledWith('owl.dash', IDENTIFIER, KEY.privateKey)
  })

  it('signs a tombstone with the identity authentication high key and broadcasts', async () => {
    stub.signingKey.mockResolvedValue(KEY)
    const {sdk, progress, ctx} = context()

    await usernameTombstone({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx)

    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    expect(progress).toHaveBeenCalledWith('broadcasting', 0, 0)
    expect(sdk.names.tombstoneName).toHaveBeenCalledWith('owl.dash', IDENTIFIER, KEY.privateKey)
  })
})
