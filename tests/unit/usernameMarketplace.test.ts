import {describe, it, expect, vi, beforeEach} from 'vitest'
import {DashPlatformSDK} from 'dash-platform-sdk'
import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {
  BatchTransitionWASM,
  DocumentTransitionWASM,
  DocumentWASM,
  IdentifierWASM,
} from 'pshenmic-dpp'

const stub = vi.hoisted(() => ({
  signingKey: vi.fn(),
  applySignature: vi.fn(),
  usernameStatus: vi.fn(),
  usernameDocumentFee: vi.fn(),
}))

vi.mock('../../src/main/platform/operations/identity/signingKey', () => ({
  signingKey: stub.signingKey,
  applySignature: stub.applySignature,
}))
vi.mock('../../src/main/platform/operations/username/status', () => ({
  usernameStatus: stub.usernameStatus,
}))
vi.mock('../../src/main/platform/operations/fee', () => ({
  usernameDocumentFee: stub.usernameDocumentFee,
}))

import {usernameSetPrice} from '../../src/main/platform/operations/username/setPrice'
import {usernameDelist} from '../../src/main/platform/operations/username/delist'
import {usernameTransfer} from '../../src/main/platform/operations/username/transfer'
import {usernameBuy} from '../../src/main/platform/operations/username/buy'
import {OperationContext} from '../../src/main/platform/operations/types'

const IDENTIFIER = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'
const SELLER = '4EfA9Jrvv3nnCFdSf7fad59851iiTRZ6Wcu6YVJ4iSeF'
const SEED = new Uint8Array(64)
const KEY = {privateKey: 'private-key', publicKey: 'public-key'}
const DOCUMENT_ID = new Uint8Array(32).fill(7)

const REGISTERED = {
  status: 'registered',
  isContested: false,
  documentId: 'doc-id',
  votesLock: null,
  votesAbstain: null,
  voteEndsAt: null,
  voteOutcome: null,
  voteWinner: null,
  contenders: [],
} as const

function makeDomain(owner: string, price?: bigint | number): DocumentWASM {
  const properties: Record<string, unknown> = {
    label: 'alice',
    normalizedLabel: 'a11ce',
    parentDomainName: 'dash',
    normalizedParentDomainName: 'dash',
    records: {identity: new IdentifierWASM(owner).bytes()},
    subdomainRules: {allowSubdomains: false},
  }
  if (price !== undefined) properties['$price'] = price
  const domain = new DocumentWASM(properties, 'domain', 2n, DPNS_DATA_CONTRACT_ID, owner, DOCUMENT_ID)
  // Proved query results decode without the type name, as they do on the network.
  domain.documentTypeName = ''
  return domain
}

const progress = vi.fn()

function makeContext(sdk: DashPlatformSDK): OperationContext {
  return {
    sdk,
    network: 'testnet',
    signal: new AbortController().signal,
    progress,
    notesSpent: () => undefined,
  } as unknown as OperationContext
}

function makeSdk(domain: DocumentWASM | undefined): DashPlatformSDK {
  const sdk = new DashPlatformSDK({network: 'testnet'})
  sdk.documents.query = vi.fn().mockResolvedValue(domain == null ? [] : [domain])
  sdk.identities.getIdentityContractNonce = vi.fn().mockResolvedValue(4n)
  sdk.identities.getIdentityBalance = vi.fn().mockResolvedValue(10_000_000_000n)
  sdk.stateTransitions.broadcast = vi.fn().mockResolvedValue(undefined)
  sdk.stateTransitions.waitForStateTransitionResult = vi.fn().mockResolvedValue(undefined)
  return sdk
}

function broadcastTransition(sdk: DashPlatformSDK) {
  const st = vi.mocked(sdk.stateTransitions.broadcast).mock.calls[0]![0]
  return {st, batch: BatchTransitionWASM.fromStateTransition(st)}
}

describe('username marketplace transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stub.signingKey.mockResolvedValue(KEY)
    stub.usernameStatus.mockResolvedValue(REGISTERED)
    stub.usernameDocumentFee.mockResolvedValue({feeCredits: 1_000n, metered: true})
  })

  it('sets an asking price on a name the identity owns', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER, 100n))
    const ctx = makeContext(sdk)

    await usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', price: 5_000n}, ctx)

    expect(sdk.documents.query).toHaveBeenCalledWith(
      DPNS_DATA_CONTRACT_ID,
      'domain',
      [['normalizedParentDomainName', '==', 'dash'], ['normalizedLabel', '==', 'a11ce']],
      undefined,
      1,
    )
    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameSetPrice', 'alice', IDENTIFIER)
    expect(sdk.identities.getIdentityContractNonce).toHaveBeenCalledWith(IDENTIFIER, DPNS_DATA_CONTRACT_ID)
    expect(progress).toHaveBeenCalledWith('signing', 0, 0)

    const {st, batch} = broadcastTransition(sdk)
    expect(batch.ownerId.base58()).toBe(IDENTIFIER)
    const transition = batch.transitions[0]!.toTransition() as DocumentTransitionWASM
    expect(transition.revision).toBe(3n)
    expect(transition.updatePriceTransition.price).toBe(5_000n)
    expect(stub.applySignature).toHaveBeenCalledWith(st, KEY.privateKey, KEY.publicKey)
  })

  it('delists by transferring the name to its current owner', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER, 5_000n))
    const ctx = makeContext(sdk)

    await usernameDelist({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, ctx)

    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameDelist', 'alice', IDENTIFIER)
    const {st, batch} = broadcastTransition(sdk)
    expect(batch.ownerId.base58()).toBe(IDENTIFIER)
    const transition = batch.transitions[0]!.toTransition() as DocumentTransitionWASM
    expect(transition.revision).toBe(3n)
    expect(transition.transferTransition.recipientId.base58()).toBe(IDENTIFIER)
    expect(stub.applySignature).toHaveBeenCalledWith(st, KEY.privateKey, KEY.publicKey)
  })

  it('refuses to list a non-positive price, a missing name or another identity name', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER, 100n))
    const ctx = makeContext(sdk)

    await expect(usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', price: 0n}, ctx))
      .rejects.toThrow('at least 1 credit')
    await expect(usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', price: -1n}, ctx))
      .rejects.toThrow('at least 1 credit')
    await expect(usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', price: 100n}, makeContext(makeSdk(makeDomain(SELLER, 100n)))))
      .rejects.toThrow('does not own')
    await expect(usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'ghost', price: 100n}, makeContext(makeSdk(undefined))))
      .rejects.toThrow('not registered')

    expect(sdk.stateTransitions.broadcast).not.toHaveBeenCalled()
  })

  it('refuses to delist a name that is not listed or not owned', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER))
    const ctx = makeContext(sdk)

    await expect(usernameDelist({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, ctx))
      .rejects.toThrow('not listed for sale')
    sdk.documents.query = vi.fn().mockResolvedValue([makeDomain(SELLER, 100n)])
    await expect(usernameDelist({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, ctx))
      .rejects.toThrow('does not own')
    sdk.documents.query = vi.fn().mockResolvedValue([])
    await expect(usernameDelist({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'ghost'}, ctx))
      .rejects.toThrow('not registered')

    expect(sdk.stateTransitions.broadcast).not.toHaveBeenCalled()
  })

  it('transfers a name to another identity and returns its fresh status', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER, 5_000n))
    const ctx = makeContext(sdk)

    const result = await usernameTransfer(
      {seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', recipient: SELLER},
      ctx,
    )

    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameTransfer', 'alice', IDENTIFIER, SELLER)
    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    const {st, batch} = broadcastTransition(sdk)
    expect(batch.ownerId.base58()).toBe(IDENTIFIER)
    const transition = batch.transitions[0]!.toTransition() as DocumentTransitionWASM
    expect(transition.revision).toBe(3n)
    expect(transition.transferTransition.recipientId.base58()).toBe(SELLER)
    expect(stub.applySignature).toHaveBeenCalledWith(st, KEY.privateKey, KEY.publicKey)
    expect(stub.usernameStatus).toHaveBeenCalledWith({identifier: SELLER, label: 'alice'}, ctx)
    expect(result).toEqual(REGISTERED)
  })

  it('refuses a transfer with an invalid recipient, missing or unowned name', async () => {
    const sdk = makeSdk(makeDomain(IDENTIFIER, 5_000n))
    const ctx = makeContext(sdk)
    const transfer = (context: OperationContext, recipient = SELLER) =>
      usernameTransfer({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', recipient}, context)

    await expect(transfer(ctx, 'not-an-identifier')).rejects.toThrow('valid identity identifier')
    await expect(transfer(makeContext(makeSdk(undefined)))).rejects.toThrow('not registered')
    await expect(transfer(makeContext(makeSdk(makeDomain(SELLER, 5_000n))))).rejects.toThrow('does not own')

    expect(sdk.stateTransitions.broadcast).not.toHaveBeenCalled()
    expect(stub.usernameDocumentFee).not.toHaveBeenCalled()
  })

  it('buys a listed name for the buyer identity and returns its fresh status', async () => {
    const sdk = makeSdk(makeDomain(SELLER, 5_000_000_000n))
    const ctx = makeContext(sdk)

    const result = await usernameBuy({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, ctx)

    expect(stub.usernameDocumentFee).toHaveBeenCalledWith(ctx, 'usernameBuy', 'alice', IDENTIFIER)
    expect(sdk.identities.getIdentityBalance).toHaveBeenCalledWith(IDENTIFIER)
    expect(stub.signingKey).toHaveBeenCalledWith(sdk, SEED, 'testnet', IDENTIFIER, 2, 'AUTHENTICATION', 'HIGH')
    const {st, batch} = broadcastTransition(sdk)
    expect(batch.ownerId.base58()).toBe(IDENTIFIER)
    const transition = batch.transitions[0]!.toTransition() as DocumentTransitionWASM
    expect(transition.revision).toBe(3n)
    expect(transition.purchaseTransition.price).toBe(5_000_000_000n)
    expect(st.getOwnerId()?.base58()).toBe(IDENTIFIER)
    expect(stub.applySignature).toHaveBeenCalledWith(st, KEY.privateKey, KEY.publicKey)
    expect(stub.usernameStatus).toHaveBeenCalledWith({identifier: IDENTIFIER, label: 'alice'}, ctx)
    expect(result).toEqual(REGISTERED)
  })

  it('refuses to buy an absent, own, unlisted, zero-priced or unaffordable name', async () => {
    const sdk = makeSdk(makeDomain(SELLER, 5_000n))
    const buy = (context: OperationContext) =>
      usernameBuy({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, context)

    await expect(buy(makeContext(makeSdk(undefined)))).rejects.toThrow('not registered')
    await expect(buy(makeContext(makeSdk(makeDomain(IDENTIFIER, 5_000n))))).rejects.toThrow('cannot buy its own')
    await expect(buy(makeContext(makeSdk(makeDomain(SELLER))))).rejects.toThrow('not listed for sale')
    await expect(buy(makeContext(makeSdk(makeDomain(SELLER, 0n))))).rejects.toThrow('0 credits')
    sdk.identities.getIdentityBalance = vi.fn().mockResolvedValue(4_999n)
    await expect(buy(makeContext(sdk))).rejects.toThrow('cannot afford')

    expect(sdk.stateTransitions.broadcast).not.toHaveBeenCalled()
  })

  it('refuses a listing or delisting whose fee the identity cannot cover', async () => {
    stub.usernameDocumentFee.mockResolvedValue({feeCredits: 10_000n, metered: true})
    const ctx = makeContext(makeSdk(makeDomain(IDENTIFIER, 5_000n)))
    ctx.sdk.identities.getIdentityBalance = vi.fn().mockResolvedValue(9_999n)

    await expect(usernameSetPrice({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', price: 1_000n}, ctx))
      .rejects.toThrow('cannot afford')
    await expect(usernameDelist({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, ctx))
      .rejects.toThrow('cannot afford')
    await expect(usernameTransfer(
      {seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice', recipient: SELLER}, ctx,
    )).rejects.toThrow('cannot afford')

    const buySdk = makeSdk(makeDomain(SELLER, 5_000n))
    buySdk.identities.getIdentityBalance = vi.fn().mockResolvedValue(14_999n)
    await expect(usernameBuy({seed: SEED, identifier: IDENTIFIER, identityIndex: 2, label: 'alice'}, makeContext(buySdk)))
      .rejects.toThrow('cannot afford')
    expect(stub.signingKey).not.toHaveBeenCalled()
    expect(ctx.sdk.stateTransitions.broadcast).not.toHaveBeenCalled()
    expect(buySdk.stateTransitions.broadcast).not.toHaveBeenCalled()
  })
})
