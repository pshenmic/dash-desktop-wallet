import { describe, it, expect } from 'vitest'
import {
  addressTransitionToPlatformTransaction,
  identityTransactionToPlatformTransaction,
  mergePlatformTransactions,
  transitionToHeader,
} from '../../src/main/src/utils/platformExplorerTransactions'
import {
  PlatformExplorerAddressTransition,
  PlatformExplorerIdentityTransaction,
  PlatformExplorerTransition,
} from '../../src/main/src/types/PlatformExplorer'
import { PlatformTransaction } from '../../src/main/src/types/PlatformTransaction'

const WALLET = 'wallet-1'
const part = (source: string, amount: bigint): {source: string, amount: bigint} => ({source, amount})
// The one key the explorer reports in both encodings. platform_addresses holds
// only the bech32m form.
const OUR_ADDRESS = 'tdash1kq79z66rh34l4u2axlz3jv34zwshggnenul6cvwn'
const OUR_ADDRESS_BASE58 = 'yRpNvoc3hd66c3rNrPRGubVd9vGUoAVpZV'
const OUR_IDENTITY = '7YLm6o78TpqiauC9oQTGeXHwAeafzzkcxBGddjbRFL2x'

function transition(overrides: Partial<PlatformExplorerAddressTransition> = {}): PlatformExplorerAddressTransition {
  return {
    hash: 'AAAA',
    index: 17,
    blockHash: 'BBBB',
    blockHeight: 246835,
    type: 'ADDRESS_FUNDS_TRANSFER',
    batchType: null,
    timestamp: '2026-01-15T16:15:33.127Z',
    gasUsed: 704433560,
    status: 'SUCCESS',
    error: null,
    incoming: false,
    amount: '-100000000',
    base58Address: OUR_ADDRESS_BASE58,
    bech32mAddress: OUR_ADDRESS,
    addressesCount: 1,
    ...overrides,
  }
}

describe('addressTransitionToPlatformTransaction', () => {
  it('keeps the signed net and reads gas as credits', () => {
    const row = addressTransitionToPlatformTransaction(transition(), WALLET)
    expect(row.netCredits).toBe(-100_000_000n)
    expect(row.gasCredits).toBe(704_433_560n)
    expect(row.sender).toEqual([part(OUR_ADDRESS, 100_000_000n)])
    expect(row.amountCredits).toBe(100_000_000n)
    expect(row.walletId).toBe(WALLET)
    expect(row.blockHeight).toBe(246835)
    expect(row.status).toBe('SUCCESS')
  })

  it('names our address in the encoding platform_addresses stores', () => {
    const row = addressTransitionToPlatformTransaction(transition(), WALLET)
    expect(row.sender).toEqual([part(OUR_ADDRESS, 100_000_000n)])
    expect(row.sender).not.toEqual([part(OUR_ADDRESS_BASE58, 100_000_000n)])
  })

  it('puts our address on the participant the transition paid when it paid us', () => {
    const row = addressTransitionToPlatformTransaction(
      transition({ incoming: true, amount: '250000000' }),
      WALLET,
    )
    expect(row.recipient).toEqual([part(OUR_ADDRESS, 250_000_000n)])
    expect(row.sender).toEqual([])
    expect(row.amountCredits).toBe(250_000_000n)
  })

  it('reads the direction off the amount when the explorer omits it', () => {
    const row = addressTransitionToPlatformTransaction(
      transition({ incoming: null, amount: '20000000' }),
      WALLET,
    )
    expect(row.recipient).toEqual([part(OUR_ADDRESS, 20_000_000n)])
    expect(row.sender).toEqual([])
  })

  it('survives an absent amount, gas and timestamp', () => {
    const row = addressTransitionToPlatformTransaction(
      transition({ amount: null, gasUsed: null, timestamp: null, status: null }),
      WALLET,
    )
    expect(row.netCredits).toBe(0n)
    expect(row.gasCredits).toBe(0n)
    expect(row.date.getTime()).toBe(0)
    expect(row.status).toBeNull()
  })
})

function identityTransaction(
  overrides: Partial<PlatformExplorerIdentityTransaction> = {},
): PlatformExplorerIdentityTransaction {
  return {
    hash: 'XXXX',
    index: 0,
    blockHash: 'BBBB',
    blockHeight: 1234,
    type: 'IDENTITY_UPDATE',
    batchType: null,
    data: null,
    timestamp: '2026-01-15T16:15:33.127Z',
    gasUsed: 22_164_320,
    status: 'SUCCESS',
    error: null,
    owner: {identifier: OUR_IDENTITY},
    incoming: null,
    amount: null,
    base58Address: null,
    bech32mAddress: null,
    ...overrides,
  }
}

describe('identityTransactionToPlatformTransaction', () => {
  it('keeps a key update as a zero-credit transition by our identity', () => {
    const row = identityTransactionToPlatformTransaction(identityTransaction(), OUR_IDENTITY, WALLET)

    expect(row).toMatchObject({
      hash: 'XXXX',
      type: 'IDENTITY_UPDATE',
      blockHeight: 1234,
      status: 'SUCCESS',
      gasCredits: 22_164_320n,
      netCredits: 0n,
      amountCredits: 0n,
    })
    expect(row.sender).toEqual([part(OUR_IDENTITY, 0n)])
    expect(row.recipient).toEqual([])
  })

  it('names the other identity as sender on a transition paid to ours', () => {
    const row = identityTransactionToPlatformTransaction(
      identityTransaction({type: 'BATCH', batchType: 'DOCUMENT_TRANSFER', owner: {identifier: 'OTHER'}}),
      OUR_IDENTITY,
      WALLET,
    )

    expect(row.type).toBe('DOCUMENT_TRANSFER')
    expect(row.sender).toEqual([part('OTHER', 0n)])
    expect(row.recipient).toEqual([part(OUR_IDENTITY, 0n)])
  })

  it('names the action inside a batch as the transition type', () => {
    const row = identityTransactionToPlatformTransaction(
      identityTransaction({type: 'BATCH', batchType: 'DOCUMENT_CREATE'}),
      OUR_IDENTITY,
      WALLET,
    )

    expect(row.type).toBe('DOCUMENT_CREATE')
  })

  it('signs credit movements from the owner and the transition type', () => {
    const received = identityTransactionToPlatformTransaction(
      identityTransaction({type: 'IDENTITY_CREATE', amount: '1000000000'}),
      OUR_IDENTITY,
      WALLET,
    )
    expect(received.netCredits).toBe(1_000_000_000n)
    expect(received.sender).toEqual([])
    expect(received.recipient).toEqual([part(OUR_IDENTITY, 1_000_000_000n)])

    const sent = identityTransactionToPlatformTransaction(
      identityTransaction({type: 'IDENTITY_CREDIT_TRANSFER', amount: '500'}),
      OUR_IDENTITY,
      WALLET,
    )
    expect(sent.netCredits).toBe(-500n)
    expect(sent.sender).toEqual([part(OUR_IDENTITY, 500n)])
    expect(sent.recipient).toEqual([])

    const incoming = identityTransactionToPlatformTransaction(
      identityTransaction({
        type: 'IDENTITY_CREDIT_TRANSFER',
        amount: '700',
        owner: {identifier: 'ExternalSenderIdentity'},
      }),
      OUR_IDENTITY,
      WALLET,
    )
    expect(incoming.netCredits).toBe(700n)
    expect(incoming.sender).toEqual([part('ExternalSenderIdentity', 700n)])
    expect(incoming.recipient).toEqual([part(OUR_IDENTITY, 700n)])
  })
})

describe('transitionToHeader', () => {
  const answer = (overrides: Partial<PlatformExplorerTransition> = {}): PlatformExplorerTransition => ({
    hash: 'EDB3279315BC3C6F2165AC79F8FBD8DFBAC29A8B0BEC8387E5A3A6F57ABD4411',
    type: 'SHIELDED_TRANSFER',
    timestamp: '2026-09-24T16:46:10.426Z',
    blockHeight: 599153,
    gasUsed: 162851200,
    status: 'SUCCESS',
    error: null,
    data: 'EAAC',
    ...overrides,
  })

  it('reads the outcome the list endpoints never carried', () => {
    expect(transitionToHeader(answer())).toEqual({
      hash: 'EDB3279315BC3C6F2165AC79F8FBD8DFBAC29A8B0BEC8387E5A3A6F57ABD4411',
      type: 'SHIELDED_TRANSFER',
      date: new Date('2026-09-24T16:46:10.426Z'),
      blockHeight: 599153,
      status: 'SUCCESS',
      gasCredits: 162_851_200n,
    })
  })

  it('reports no status for a transition the index has yet to finish', () => {
    const header = transitionToHeader(answer({status: 'PENDING', blockHeight: null, gasUsed: null}))
    expect(header.status).toBeNull()
    expect(header.blockHeight).toBeNull()
    expect(header.gasCredits).toBe(0n)
  })
})

describe('mergePlatformTransactions', () => {
  it('folds the two sides of an identity funded from our own address into one internal row', () => {
    const hash = 'EEEE'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(
        transition({ hash, type: 'IDENTITY_TOP_UP_FROM_ADDRESSES', amount: '-1000000000' }),
        WALLET,
      ),
      identityTransactionToPlatformTransaction(
        identityTransaction({
          hash, type: 'IDENTITY_TOP_UP_FROM_ADDRESSES', amount: '1000000000',
          timestamp: '2025-01-12T08:07:25.094Z', gasUsed: 120337200,
        }),
        OUR_IDENTITY,
        WALLET,
      ),
    ])

    expect(merged).toHaveLength(1)
    // Ours on both participants, so the wallet is out the fee and nothing else — and
    // the row still says which address funded which identity, and with how much.
    expect(merged[0].netCredits).toBe(0n)
    expect(merged[0].amountCredits).toBe(1_000_000_000n)
    expect(merged[0].sender).toEqual([part(OUR_ADDRESS, 1_000_000_000n)])
    expect(merged[0].recipient).toEqual([part(OUR_IDENTITY, 1_000_000_000n)])
  })

  it('keeps a participant only one side of the transition names', () => {
    const hash = 'IIII'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(transition({ hash, incoming: true, amount: '900' }), WALLET),
      identityTransactionToPlatformTransaction(
        identityTransaction({
          hash, type: 'IDENTITY_CREDIT_TRANSFER', amount: '900',
          timestamp: '2025-01-12T08:07:25.094Z', owner: {identifier: 'ExternalSenderIdentity'},
        }),
        OUR_IDENTITY,
        WALLET,
      ),
    ])
    expect(merged[0].sender).toEqual([part('ExternalSenderIdentity', 900n)])
    // Both walks named a participant this transition paid: our address, and the
    // identity the transactions endpoint reports.
    expect(merged[0].recipient).toEqual([part(OUR_ADDRESS, 900n), part(OUR_IDENTITY, 900n)])
  })

  // One transition pays several addresses and is paid by several, and each
  // walk only ever names the one address it asked about.
  it('collects every participant the walks named, not just the first', () => {
    const hash = 'KKKK'
    const second = 'tdash1kzzz9z66rh34l4u2axlz3jv34zwshggnenul6cvw'
    const third = 'tdash1kyyy9z66rh34l4u2axlz3jv34zwshggnenul6cvw'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(transition({ hash, amount: '-100000' }), WALLET),
      addressTransitionToPlatformTransaction(
        transition({ hash, amount: '-456766601000', bech32mAddress: second }),
        WALLET,
      ),
      addressTransitionToPlatformTransaction(
        transition({ hash, incoming: true, amount: '186061977000', bech32mAddress: third }),
        WALLET,
      ),
    ])

    expect(merged[0].sender).toEqual([part(OUR_ADDRESS, 100_000n), part(second, 456_766_601_000n)])
    expect(merged[0].recipient).toEqual([part(third, 186_061_977_000n)])
  })

  it('names one participant once however many walks report it', () => {
    const hash = 'LLLL'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(transition({ hash }), WALLET),
      addressTransitionToPlatformTransaction(transition({ hash }), WALLET),
    ])

    expect(merged[0].sender).toEqual([part(OUR_ADDRESS, 100_000_000n)])
  })

  it('never sums the amount of one transition twice', () => {
    const hash = 'JJJJ'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(transition({ hash, amount: '-900' }), WALLET),
      identityTransactionToPlatformTransaction(
        identityTransaction({
          hash, type: 'IDENTITY_CREATE', amount: '900', timestamp: '2025-01-12T08:07:25.094Z',
        }),
        OUR_IDENTITY,
        WALLET,
      ),
    ])
    expect(merged[0].amountCredits).toBe(900n)
  })

  it('never sums the gas of one transition twice', () => {
    const hash = 'FFFF'
    const merged = mergePlatformTransactions([
      addressTransitionToPlatformTransaction(transition({ hash, gasUsed: 500 }), WALLET),
      identityTransactionToPlatformTransaction(
        identityTransaction({
          hash, type: 'IDENTITY_CREATE', amount: '1000000000', gasUsed: 500,
          timestamp: '2025-01-12T08:07:25.094Z',
        }),
        OUR_IDENTITY,
        WALLET,
      ),
    ])
    expect(merged[0].gasCredits).toBe(500n)
  })

  it('takes the block height and status from whichever side reports them', () => {
    const hash = 'GGGG'
    const merged = mergePlatformTransactions([
      identityTransactionToPlatformTransaction(
        identityTransaction({
          hash, type: 'IDENTITY_CREATE', amount: '1000000000', blockHeight: null, status: null,
          timestamp: '2025-01-12T08:07:25.094Z',
        }),
        OUR_IDENTITY,
        WALLET,
      ),
      addressTransitionToPlatformTransaction(transition({ hash, blockHeight: 999, status: 'SUCCESS' }), WALLET),
    ])
    expect(merged[0].blockHeight).toBe(999)
    expect(merged[0].status).toBe('SUCCESS')
  })

  it('leaves unrelated transitions alone and orders them newest first', () => {
    const rows: PlatformTransaction[] = [
      addressTransitionToPlatformTransaction(transition({ hash: 'OLD', timestamp: '2024-01-01T00:00:00.000Z' }), WALLET),
      addressTransitionToPlatformTransaction(transition({ hash: 'NEW', timestamp: '2026-01-01T00:00:00.000Z' }), WALLET),
    ]
    const merged = mergePlatformTransactions(rows)
    expect(merged.map((row) => row.hash)).toEqual(['NEW', 'OLD'])
  })

  it('does not mutate the rows handed to it', () => {
    const row = addressTransitionToPlatformTransaction(transition({ hash: 'HHHH' }), WALLET)
    mergePlatformTransactions([row, addressTransitionToPlatformTransaction(transition({ hash: 'HHHH' }), WALLET)])
    expect(row.netCredits).toBe(-100_000_000n)
  })
})
