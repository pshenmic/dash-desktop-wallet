import { describe, expect, it } from 'vitest'
import { bech32m } from '@scure/base'
import type { PlatformTransaction } from '../../src/renderer/src/api/types'
import type { WalletTransactionOwnership } from '../../src/renderer/src/types/WalletTransaction'
import {
  mapPlatformTransaction,
  platformInternalTransferFee,
  platformParticipantUrl,
  platformTransactionDate,
  platformTransactionStatus,
  platformTransactionTitle,
} from '../../src/renderer/src/utils/platformTransactions'
import { formatTransactionCardAmount, mergeWalletTransactions, transactionCardDisplay } from '../../src/renderer/src/utils/walletTransactions'
import { computeTxTotals } from '../../src/renderer/src/utils/transactionFilters'

function transaction(overrides: Partial<PlatformTransaction> = {}): PlatformTransaction {
  const netCredits = overrides.netCredits ?? -1_000n
  return {
    walletId: 'wallet',
    hash: 'ABC123',
    type: 'ADDRESS_FUNDS_TRANSFER',
    date: new Date(2026, 8, 20, 12, 30),
    blockHeight: 123,
    status: 'SUCCESS',
    error: null,
    gasCredits: 1_000n,
    netCredits,
    amountCredits: netCredits < 0n ? -netCredits : netCredits,
    sender: [{ source: 'senderIdentity', amount: 1_000n }],
    recipient: [{ source: 'recipientIdentity', amount: 1_000n }],
    ...overrides,
  }
}

describe('Platform transaction display', () => {
  it('counts all participants on the selected side in the card', () => {
    expect(mapPlatformTransaction(transaction({ sender: [{ source: 'first', amount: 2n }, { source: 'second', amount: 3n }], netCredits: 1n })))
      .toMatchObject({ subtitleLabel: 'From', labelValue: '2 inputs' })
    expect(mapPlatformTransaction(transaction({ recipient: [{ source: 'third', amount: 2n }, { source: 'fourth', amount: 3n }] })))
      .toMatchObject({ subtitleLabel: 'To', labelValue: '2 outputs' })
  })

  it.each([
    { netCredits: 9_007_199_254_740_993n, direction: 'in', status: 'SUCCESS', cardStatus: 'success', subtitleLabel: 'From', labelValue: 'senderIdentity' },
    { netCredits: -9_007_199_254_740_993n, direction: 'out', status: 'FAIL', cardStatus: 'failed', subtitleLabel: 'To', labelValue: 'recipientIdentity' },
    { netCredits: 0n, direction: 'neutral', status: null, cardStatus: 'unknown', subtitleLabel: 'To', labelValue: 'recipientIdentity' },
  ] as const)('maps $direction balance changes without losing credits or inferring status', ({ netCredits, direction, status, cardStatus, subtitleLabel, labelValue }) => {
    const raw = transaction({ netCredits, status })
    expect(mapPlatformTransaction(raw)).toEqual({
      id: raw.hash,
      status: cardStatus,
      kind: 'platform',
      title: 'Address Funds Transfer',
      subtitleLabel,
      labelValue,
      amount: raw.amountCredits,
      date: raw.date,
      direction,
    })
  })

  it('shows what the transition moved, so a transfer between the wallet\u2019s own participants is not displayed as zero', () => {
    expect(mapPlatformTransaction(transaction({ netCredits: 0n, amountCredits: 9_007_199_254_740_993n })))
      .toMatchObject({ amount: 9_007_199_254_740_993n, direction: 'neutral' })
  })

  it('uses netCredits rather than gross amountCredits for shielded spends with change on cards and totals', () => {
    const raw = transaction({
      type: 'SHIELDED_TRANSFER',
      netCredits: -5_114_140_000n,
      gasCredits: 114_140_000n,
      amountCredits: 130_000_000_000n,
      sender: [{ source: 'ownDiversifiedShielded', amount: 130_000_000_000n }],
      recipient: [{ source: 'ownDefaultShielded', amount: 124_885_860_000n }],
    })
    expect(mapPlatformTransaction(raw)).toMatchObject({ amount: 5_114_140_000n, direction: 'out' })
    expect(computeTxTotals(mergeWalletTransactions([], [raw]))).toEqual({
      receivedCredits: 0n,
      sentCredits: 5_114_140_000n,
    })
  })

  it('maps unavailable dates to null and falls back to the end the source named', () => {
    expect(mapPlatformTransaction(transaction({ date: new Date(0), recipient: [] })))
      .toMatchObject({ date: null, subtitleLabel: 'From', labelValue: 'senderIdentity' })
    expect(mapPlatformTransaction(transaction({ date: new Date(NaN), sender: [], recipient: [] })))
      .toMatchObject({ date: null, labelValue: 'Unavailable' })
  })

  it('keeps unknown status distinct from success, failure and pending', () => {
    expect(platformTransactionStatus(null)).toBe('Status unavailable')
    expect(platformTransactionStatus('SUCCESS')).toBe('Success')
    expect(platformTransactionStatus('FAIL')).toBe('Failed')
  })

  it('does not display the epoch or an invalid date as a transaction date', () => {
    expect(platformTransactionDate(new Date(0), true)).toBe('Date unavailable')
    expect(platformTransactionDate(new Date(NaN))).toBe('Date unavailable')
    expect(platformTransactionDate(transaction().date, true)).toBe('20 Sept 2026 12:30')
  })

  it('supports unknown operation names', () => {
    expect(platformTransactionTitle('FUTURE_OPERATION')).toBe('Future Operation')
    expect(platformTransactionTitle('')).toBe('Unknown operation')
  })

  it.each<[string, string]>([
    ['IDENTITY_UPDATE', 'Identity Update'],
    ['DOCUMENT_CREATE', 'Document Create'],
    ['DOCUMENT_TRANSFER', 'Document Transfer'],
    ['MASTERNODE_VOTE', 'Masternode Vote'],
  ])('maps zero-credit %s transition as neutral without internal transfer classification', (type, title) => {
    const raw = transaction({
      type,
      netCredits: 0n,
      amountCredits: 0n,
      gasCredits: 12_345n,
      sender: [{ source: 'ownIdentity', amount: 0n }],
      recipient: [],
    })
    const card = mapPlatformTransaction(raw)
    expect(card).toMatchObject({
      kind: 'platform',
      title,
      direction: 'neutral',
      amount: 0n,
      subtitleLabel: 'From',
      labelValue: 'ownIdentity',
    })
    expect(card.internalTransfer).toBeUndefined()
    expect(platformInternalTransferFee(raw, {
      walletId: 'wallet',
      core: new Set(),
      platform: new Set(),
      identities: new Set(['ownIdentity']),
      shielded: new Set(),
    })).toBeNull()
  })
})

describe('Platform internal transfers', () => {
  function ownership(): WalletTransactionOwnership {
    return {
      walletId: 'wallet',
      core: new Set(['ownCore']),
      platform: new Set(['ownPlatform', 'otherOwnPlatform']),
      identities: new Set(['senderIdentity', 'recipientIdentity']),
      shielded: new Set(['ownShielded', 'otherOwnShielded']),
    }
  }

  function addressTransfer(overrides: Partial<PlatformTransaction> = {}): PlatformTransaction {
    return transaction({
      hash: '87409956A626C016BC36F28BDFCDBC154157E6D032DABB428C2BA7D589650AE2',
      netCredits: 0n,
      gasCredits: 3_234_380n,
      amountCredits: 94_219_326_000n,
      sender: [{ source: 'ownPlatform', amount: 94_219_326_000n }],
      recipient: [{ source: 'otherOwnPlatform', amount: 94_219_326_000n }],
      ...overrides,
    })
  }

  it('restores an indexed self transfer and its actual gas from fresh transaction and ownership data', () => {
    const raw = addressTransfer()
    expect(platformInternalTransferFee(raw, ownership())).toBe(3_234_380n)
    expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(3_234_380n)
  })

  it('accepts several visible owned ends and uses gas rather than the displayed net or principal', () => {
    const raw = addressTransfer({
      netCredits: -7n,
      sender: [
        { source: 'ownPlatform', amount: 50_000_000_000n },
        { source: 'otherOwnPlatform', amount: 50_000_000_007n },
      ],
      recipient: [
        { source: 'ownPlatform', amount: 100_000_000_000n },
        { source: 'otherOwnPlatform', amount: 1n },
      ],
    })
    expect(platformInternalTransferFee(raw, ownership())).toBe(3_234_380n)
  })

  it.each([
    { sender: [] },
    { recipient: [] },
    { sender: [{ source: 'externalPlatform', amount: 100_000_000_000n }] },
    { recipient: [{ source: 'externalPlatform', amount: 100_000_000_000n }] },
    { recipient: [{ source: 'ownPlatform', amount: 50_000_000_000n }, { source: 'externalPlatform', amount: 50_000_000_000n }] },
    { sender: [{ source: 'ownPlatform', amount: 0n }] },
    { recipient: [{ source: 'ownPlatform', amount: -1n }] },
    { gasCredits: 0n },
    { status: 'FAIL' as const },
    { status: null },
    { error: 'failed' },
    { blockHeight: null },
    { blockHeight: 0 },
    { walletId: 'another-wallet' },
    { type: 'FUTURE_OPERATION' },
  ])('leaves unavailable, external or unsuccessful address transfer data unchanged', (overrides) => {
    const raw = addressTransfer(overrides)
    expect(platformInternalTransferFee(raw, ownership())).toBeNull()
    expect(mapPlatformTransaction(raw)).toMatchObject({ amount: raw.amountCredits, title: platformTransactionTitle(raw.type) })
  })

  it('does not call an unshield loss a fee when shielded change may be unreadable', () => {
    const raw = transaction({
      type: 'UNSHIELD',
      netCredits: -90_000_000_000n,
      gasCredits: 168_934_000n,
      amountCredits: 100_000_000_000n,
      sender: [{ source: 'ownShielded', amount: 100_000_000_000n }],
      recipient: [{ source: 'ownPlatform', amount: 10_000_000_000n }],
    })
    expect(platformInternalTransferFee(raw, ownership())).toBeNull()
    expect(mapPlatformTransaction(raw)).toMatchObject({ title: 'Unshield', amount: 90_000_000_000n })
  })

  it('recognizes internal SHIELDED_TRANSFER only when both ends are owned and net difference equals gas', () => {
    const raw = transaction({
      type: 'SHIELDED_TRANSFER',
      netCredits: -114_140_000n,
      gasCredits: 114_140_000n,
      amountCredits: 130_114_140_000n,
      sender: [{ source: 'ownShielded', amount: 130_114_140_000n }],
      recipient: [{ source: 'otherOwnShielded', amount: 130_000_000_000n }],
    })
    expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(114_140_000n)
    // External shielded transfer where change went back to our own address must not be treated as internal.
    expect(platformInternalTransferFee({
      ...raw,
      netCredits: -5_114_140_000n,
      sender: [{ source: 'otherOwnShielded', amount: 130_000_000_000n }],
      recipient: [{ source: 'ownShielded', amount: 124_885_860_000n }],
    }, ownership())).toBeNull()
    expect(platformInternalTransferFee({ ...raw, sender: [{ source: 'externalShielded', amount: 130_114_140_000n }] }, ownership())).toBeNull()
    expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'externalShielded', amount: 130_000_000_000n }] }, ownership())).toBeNull()
    expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'otherOwnShielded', amount: 130_114_140_000n }] }, ownership())).toBeNull()
  })

  it('recognizes internal SHIELD only with owned sources, shielded target and reconciled gas', () => {
    const raw = transaction({
      type: 'SHIELD',
      netCredits: -162_851_200n,
      gasCredits: 162_851_200n,
      amountCredits: 200_162_851_200n,
      sender: [{ source: 'ownPlatform', amount: 200_162_851_200n }],
      recipient: [{ source: 'otherOwnShielded', amount: 200_000_000_000n }],
    })
    expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(162_851_200n)
    expect(platformInternalTransferFee({
      ...raw,
      recipient: [{ source: 'otherOwnShielded', amount: 190_000_000_000n }, { source: 'otherOwnPlatform', amount: 10_000_000_000n }],
    }, ownership())).toBe(162_851_200n)
    expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'externalShielded', amount: 200_000_000_000n }] }, ownership())).toBeNull()
    expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'otherOwnPlatform', amount: 200_000_000_000n }] }, ownership())).toBeNull()
    expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'otherOwnShielded', amount: 200_162_851_200n }] }, ownership())).toBeNull()
  })

  it('recognizes internal IDENTITY_CREATE_FROM_SHIELDED_POOL with owned shielded source, identity target and optional change', () => {
    const raw = transaction({
      type: 'IDENTITY_CREATE_FROM_SHIELDED_POOL',
      netCredits: -7n,
      gasCredits: 7n,
      amountCredits: 1_307n,
      sender: [{ source: 'ownShielded', amount: 1_307n }],
      recipient: [{ source: 'recipientIdentity', amount: 1_000n }, { source: 'otherOwnShielded', amount: 300n }],
    })
    expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(7n)
    expect(platformInternalTransferFee({
      ...raw,
      sender: [{ source: 'ownShielded', amount: 1_300n }],
    }, ownership())).toBe(7n)
    expect(platformInternalTransferFee({ ...raw, sender: [{ source: 'externalShielded', amount: 1_307n }] }, ownership())).toBeNull()
    expect(platformInternalTransferFee({
      ...raw,
      recipient: [{ source: 'recipientIdentity', amount: 1_000n }, { source: 'externalShielded', amount: 300n }],
    }, ownership())).toBeNull()
    expect(platformInternalTransferFee({
      ...raw,
      recipient: [{ source: 'recipientIdentity', amount: 500n }, { source: 'senderIdentity', amount: 800n }],
    }, ownership())).toBeNull()
    expect(platformInternalTransferFee({
      ...raw,
      recipient: [{ source: 'recipientIdentity', amount: 999n }, { source: 'otherOwnShielded', amount: 300n }],
    }, ownership())).toBeNull()
  })

  it.each(['IDENTITY_TOP_UP_FROM_ADDRESSES', 'IDENTITY_CREATE_FROM_ADDRESSES'])
    // eslint-disable-next-line no-unexpected-multiline
    ('recognizes %s only with owned sources, target and change and a reconciled actual fee', (type) => {
      const raw = transaction({
        type, gasCredits: 7n, netCredits: -7n,
        sender: [{ source: 'ownPlatform', amount: 807n }, { source: 'otherOwnPlatform', amount: 500n }],
        recipient: [{ source: 'recipientIdentity', amount: 1_000n }, { source: 'otherOwnPlatform', amount: 300n }],
      })
      expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(7n)
      expect(platformInternalTransferFee({ ...raw, sender: raw.sender.slice(0, 1) }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, sender: [{ source: 'externalPlatform', amount: 1_307n }] }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, recipient: [...raw.recipient, { source: 'externalRefund', amount: 1n }] }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'ownPlatform', amount: 1_300n }] }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, recipient: [{ source: 'recipientIdentity', amount: 600n }, { source: 'senderIdentity', amount: 700n }] }, ownership())).toBeNull()
    })

  it.each(['IDENTITY_CREDIT_TRANSFER_TO_ADDRESS', 'IDENTITY_CREDIT_TRANSFER_TO_ADDRESSES'])
    // eslint-disable-next-line no-unexpected-multiline
    ('recognizes %s paying several owned Platform addresses without losing outputs', (type) => {
      const raw = transaction({
        type, gasCredits: 7n,
        sender: [{ source: 'senderIdentity', amount: 1_307n }],
        recipient: [{ source: 'ownPlatform', amount: 1_000n }, { source: 'otherOwnPlatform', amount: 300n }],
      })
      expect(platformInternalTransferFee(structuredClone(raw), ownership())).toBe(7n)
      expect(platformInternalTransferFee({ ...raw, recipient: raw.recipient.slice(0, 1) }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, recipient: [...raw.recipient, { source: 'externalPlatform', amount: 1n }] }, ownership())).toBeNull()
      expect(platformInternalTransferFee({ ...raw, sender: [{ source: 'externalIdentity', amount: 1_307n }] }, ownership())).toBeNull()
    })

  it.each(['IDENTITY_TOP_UP_FROM_ADDRESSES', 'IDENTITY_CREATE_FROM_ADDRESSES', 'IDENTITY_CREDIT_TRANSFER_TO_ADDRESS', 'IDENTITY_CREDIT_TRANSFER_TO_ADDRESSES'])
    // eslint-disable-next-line no-unexpected-multiline
    ('rejects incomplete or unreconciled %s history even when the named participants are owned', (type) => {
      const fromIdentity = type.startsWith('IDENTITY_CREDIT_TRANSFER_TO_ADDRESS')
      const raw = transaction({
        type, gasCredits: 7n,
        sender: [{ source: fromIdentity ? 'senderIdentity' : 'ownPlatform', amount: 1_007n }],
        recipient: [{ source: fromIdentity ? 'ownPlatform' : 'recipientIdentity', amount: 1_000n }],
      })
      expect(platformInternalTransferFee(raw, ownership())).toBe(7n)
      for (const overrides of [
        { sender: [] }, { recipient: [] }, { status: null }, { blockHeight: null },
        { sender: [{ ...raw.sender[0], amount: 1_008n }] },
        { recipient: [{ ...raw.recipient[0], amount: 1_008n }] },
      ]) {
        const incomplete = { ...raw, ...overrides }
        expect(platformInternalTransferFee(incomplete, ownership())).toBeNull()
        expect(mapPlatformTransaction(incomplete).internalTransfer).toBeUndefined()
      }
    })

  it.each(['IDENTITY_TOP_UP_FROM_ADDRESSES', 'IDENTITY_CREATE_FROM_ADDRESSES', 'IDENTITY_CREDIT_TRANSFER_TO_ADDRESS', 'IDENTITY_CREDIT_TRANSFER_TO_ADDRESSES'])
  // eslint-disable-next-line no-unexpected-multiline
  ('reports the fee for %s when both sides carry the same amount', (type) => {
    const fromIdentity = type.startsWith('IDENTITY_CREDIT_TRANSFER_TO_ADDRESS')
    const raw = transaction({
      type, gasCredits: 7_927_360n,
      sender: [{source: fromIdentity ? 'senderIdentity' : 'ownPlatform', amount: 100_000_000_000n}],
      recipient: [{source: fromIdentity ? 'ownPlatform' : 'recipientIdentity', amount: 100_000_000_000n}],
    })
    expect(platformInternalTransferFee(raw, ownership())).toBe(7_927_360n)
  })

  it.each(['CREDIT_TRANSFER', 'IDENTITY_CREDIT_TRANSFER'])('recognizes the complete one-to-one identity operation %s', (type) => {
    const raw = transaction({ type, status: null, blockHeight: null, netCredits: 0n, gasCredits: 7_927_360n })
    expect(platformInternalTransferFee(raw, ownership())).toBe(7_927_360n)
  })

  it.each([
    { sender: [{ source: 'externalIdentity', amount: 1_000n }] },
    { recipient: [{ source: 'externalIdentity', amount: 1_000n }] },
    { sender: [{ source: 'senderIdentity', amount: 500n }, { source: 'recipientIdentity', amount: 500n }] },
    { recipient: [{ source: 'recipientIdentity', amount: 999n }] },
    { recipient: [{ source: 'senderIdentity', amount: 1_000n }] },
    { gasCredits: 0n },
    { status: 'FAIL' as const },
    { error: 'rejected' },
  ])('requires owned complete identity ends and actual gas', (overrides) => {
    expect(platformInternalTransferFee(transaction({ type: 'CREDIT_TRANSFER', ...overrides }), ownership())).toBeNull()
  })

  it('keeps fee display metadata separate from the original operation and principal', () => {
    const raw = addressTransfer({ gasCredits: 1n })
    const fee = platformInternalTransferFee(raw, ownership())!
    const presented = { ...raw, internalTransferFeeCredits: fee }
    expect(mapPlatformTransaction(presented)).toMatchObject({ title: 'Address Funds Transfer', internalTransfer: true, internalTransferFee: 1n, amount: 94_219_326_000n, direction: 'neutral' })
    expect(mapPlatformTransaction(raw)).toMatchObject({ title: 'Address Funds Transfer', amount: 94_219_326_000n, direction: 'neutral' })
    expect(mapPlatformTransaction(raw).internalTransfer).toBeUndefined()
    expect(raw.type).toBe('ADDRESS_FUNDS_TRANSFER')
    expect(raw.amountCredits).toBe(94_219_326_000n)
    const history = mergeWalletTransactions([], [presented])
    expect(history[0]).toMatchObject({ title: 'Address Funds Transfer', internalTransfer: true, internalTransferFee: 1n, amount: 94_219_326_000n, direction: 'neutral', type: 'platform:ADDRESS_FUNDS_TRANSFER' })
    expect(computeTxTotals(history)).toEqual({ receivedCredits: 0n, sentCredits: 0n })
    expect(formatTransactionCardAmount({ ...history[0], ...transactionCardDisplay(history[0]) })).toEqual({ value: '0.00000000001', duffs: 0n })
  })
})

describe('Transaction card amount formatting', () => {
  it('preserves sub-duff credits in the Platform amount while converting only the fiat input to duffs', () => {
    expect(formatTransactionCardAmount({ kind: 'platform', amount: 1n }))
      .toEqual({ value: '0.00000000001', duffs: 0n })
    expect(formatTransactionCardAmount({ kind: 'platform', amount: 9_007_199_254_740_993n }))
      .toEqual({ value: '90071.99254740993', duffs: 9_007_199_254_740n })
  })

  it('treats Core card amounts as duffs', () => {
    expect(formatTransactionCardAmount({ kind: 'core', amount: 1n }))
      .toEqual({ value: '0.00000001', duffs: 1n })
  })
})

describe('Platform participant explorer links', () => {
  it('links validated addresses and identities on the selected network', () => {
    const address = bech32m.encode('tdash', bech32m.toWords(new Uint8Array(21)))
    const identity = '3MvpYDCTH9RmbpeJU7C1nYe3tLhf28UQA5PMAmKy4TeC'
    expect(platformParticipantUrl(address, 'testnet')).toBe(`https://testnet.platform-explorer.com/platformAddress/${address}`)
    expect(platformParticipantUrl(identity, 'mainnet')).toBe(`https://platform-explorer.com/identity/${identity}`)
    expect(platformParticipantUrl(address, 'mainnet')).toBeNull()
    expect(platformParticipantUrl('unknown-participant', 'testnet')).toBeNull()
    expect(platformParticipantUrl('tdash1invalid', 'testnet')).toBeNull()
  })
})
