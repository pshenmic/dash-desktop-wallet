import {describe, it, expect, vi, beforeEach} from 'vitest'

const stub = vi.hoisted(() => ({
  signingKey: vi.fn(),
  usernameDocumentFee: vi.fn(),
}))

vi.mock('../../src/main/platform/operations/identity/signingKey', () => ({signingKey: stub.signingKey}))
vi.mock('../../src/main/platform/operations/fee', () => ({usernameDocumentFee: stub.usernameDocumentFee}))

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
    identities: {
      getIdentityBalance: vi.fn().mockResolvedValue(10_000n),
    },
  }
  const progress = vi.fn()
  const ctx = {sdk, network: 'testnet', progress} as unknown as OperationContext
  return {sdk, progress, ctx}
}

describe('giving up a username', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stub.signingKey.mockResolvedValue(KEY)
    stub.usernameDocumentFee.mockResolvedValue({feeCredits: 1_000n, metered: true})
  })

  it('signs a delete with the identity authentication high key and broadcasts', async () => {
    const {sdk, progress, ctx} = context()

    await usernameDelete({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx)

    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameDelete', 'owl', IDENTIFIER)
    expect(progress).toHaveBeenCalledWith('broadcasting', 0, 0)
    expect(sdk.names.deleteName).toHaveBeenCalledWith('owl.dash', IDENTIFIER, KEY.privateKey)
  })

  it('signs a tombstone with the identity authentication high key and broadcasts', async () => {
    const {sdk, progress, ctx} = context()

    await usernameTombstone({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx)

    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameTombstone', 'owl', IDENTIFIER)
    expect(progress).toHaveBeenCalledWith('broadcasting', 0, 0)
    expect(sdk.names.tombstoneName).toHaveBeenCalledWith('owl.dash', IDENTIFIER, KEY.privateKey)
  })

  it('refuses before signing when the identity cannot cover the fee', async () => {
    stub.usernameDocumentFee.mockResolvedValue({feeCredits: 10_001n, metered: true})
    const {sdk, ctx} = context()

    await expect(usernameDelete({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx))
      .rejects.toThrow('cannot afford')
    await expect(usernameTombstone({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'owl'}, ctx))
      .rejects.toThrow('cannot afford')
    expect(stub.signingKey).not.toHaveBeenCalled()
    expect(sdk.names.deleteName).not.toHaveBeenCalled()
    expect(sdk.names.tombstoneName).not.toHaveBeenCalled()
  })
})
