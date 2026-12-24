import { describe, it, expect } from 'vitest'
import type { PlatformTransaction, TransactionNoteDto } from '../../src/renderer/src/api/types'
import type { WalletTxItem } from '../../src/renderer/src/types/WalletTransaction'
import {
  buildExportFileName,
  filterHistoryForExport,
  standardTransactionsToCsv,
  summarizeExportRows,
  taxTransactionsToCsv,
} from '../../src/renderer/src/utils/taxCsv'
import { mergeWalletTransactions } from '../../src/renderer/src/utils/walletTransactions'

const ONE_DASH = 100_000_000n

function coreTx(overrides: Partial<WalletTxItem> = {}): WalletTxItem {
  return {
    id: 'a'.repeat(64),
    status: 'success',
    confirmations: 10,
    blockHeight: 200000,
    size: 225,
    kind: 'core',
    txType: 'CLASSIC',
    typeLabel: 'Classic',
    title: 'Receive',
    subtitleLabel: 'from',
    labelValue: 'XySenderAddress1111111111111111111',
    amount: ONE_DASH,
    usdAmount: '0',
    date: new Date('2026-03-15T12:00:00.000Z'),
    direction: 'in',
    vin: [{ addr: 'XySender', value: '1.0001', n: 0, prevTxId: 'p', prevVout: 0, sequence: 0 }],
    vout: [{ address: 'XyMine', value: '1.0', n: 0, spentTxId: '', spentIndex: 0, spentHeight: 0 }],
    ...overrides,
  }
}

function platformTx(overrides: Partial<PlatformTransaction> = {}): PlatformTransaction {
  return {
    walletId: 'w1',
    hash: 'b'.repeat(64),
    type: 'ADDRESS_FUNDS_TRANSFER',
    date: new Date('2026-03-20T09:00:00.000Z'),
    blockHeight: 500,
    status: 'SUCCESS',
    error: null,
    gasCredits: 100_000_000n, // 0.001 DASH = 100000 duffs? No: 1e11 credits = 1 DASH -> 1e8 = 0.001 DASH
    netCredits: -25_000_000_000n, // -0.25 DASH
    amountCredits: 25_000_000_000n,
    sender: [{ source: 'tdash1sender', amount: 25_000_000_000n }],
    recipient: [{ source: 'tdash1recipient', amount: 24_900_000_000n }],
    ...overrides,
  }
}

function shieldedTx(): PlatformTransaction {
  return platformTx({
    hash: 'c'.repeat(64),
    type: 'SHIELD',
    date: new Date('2025-06-10T18:30:00.000Z'),
    gasCredits: 50_000_000n,
    netCredits: -10_000_000_000n,
    amountCredits: 10_000_000_000n,
  })
}

describe('taxCsv helpers', () => {
  const core = coreTx()
  const platform = platformTx()
  const shielded = shieldedTx()
  const notes = new Map<string, TransactionNoteDto>([
    [core.id, { walletId: 'w1', txid: core.id, note: '=SUM(A1:A2), "quoted"\nline2', taxCategory: 'masternode_reward', updatedAt: 1 }],
    [platform.hash, { walletId: 'w1', txid: platform.hash, note: '@cmd +fee -tax', taxCategory: null, updatedAt: 2 }],
  ])
  const platformByHash = new Map([
    [platform.hash, platform],
    [shielded.hash, shielded],
  ])
  const merged = mergeWalletTransactions([core], [platform, shielded], [], notes)

  it('builds Standard CSV with RFC 4180 quoting and formula injection neutralization across Core, Platform, and Shielded', () => {
    const csv = standardTransactionsToCsv(merged, notes, { platformByHash })
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe(
      'Date (ISO-8601),Chain,Type,Direction,Amount (DASH),Fee (DASH),Address,Transaction ID,Status,Confirmations,Block Height,Tax Category,Note',
    )
    // Shielded note is empty, platform note neutralized, core note quoted & neutralized
    expect(csv).toContain(`"'=SUM(A1:A2), ""quoted""\nline2"`)
    expect(csv).toContain(`'@cmd +fee -tax`)
    expect(csv).toContain(',Core,Classic,Received,1,')
    expect(csv).toContain(',Platform,Address Funds Transfer,Sent,-0.25,0.001,')
    expect(csv).toContain(',Shielded,Shield,Sent,-0.1,0.0005,')
    expect(csv).toContain(',Masternode Reward,')
  })

  it('builds Tax CSV with separate received/sent columns, fiat values, fees, and inferred/custom tax categories', () => {
    const csv = taxTransactionsToCsv(merged, notes, {
      platformByHash,
      fiatRate: 25,
      fiatCurrency: 'usd',
    })
    const rows = csv.split('\r\n')
    expect(rows[0]).toBe(
      'Date (ISO-8601),Chain,Type,Received Amount (DASH),Sent Amount (DASH),Fee (DASH),Fiat Value,Fiat Currency,Tax Category,Transaction ID,Note',
    )
    expect(rows[1]).toBe(
      `2026-03-20T09:00:00.000Z,Platform,Address Funds Transfer,,0.25,0.001,6.25,USD,Expense,${platform.hash},'@cmd +fee -tax`,
    )
    expect(rows[2]).toContain(
      `2026-03-15T12:00:00.000Z,Core,Classic,1,,,25.00,USD,Masternode Reward,${core.id},"'=SUM(A1:A2), ""quoted""\nline2"`,
    )
    expect(rows[3]).toBe(
      `2025-06-10T18:30:00.000Z,Shielded,Shield,,0.1,0.0005,2.50,USD,Transfer,${shielded.hash},`,
    )
  })

  it('filters export rows by date range and layer toggles', () => {
    const now = new Date('2026-08-01T12:00:00.000Z')
    const all = filterHistoryForExport(merged, platformByHash, {
      dateRange: 'all', includePlatform: true, includeShielded: true, now,
    })
    expect(summarizeExportRows(all, platformByHash)).toEqual({
      total: 3, core: 1, platform: 1, shielded: 1,
    })

    const thisYear = filterHistoryForExport(merged, platformByHash, {
      dateRange: 'currentYear', includePlatform: true, includeShielded: true, now,
    })
    expect(thisYear.map((tx) => tx.id)).toEqual([platform.hash, core.id])

    const lastYear = filterHistoryForExport(merged, platformByHash, {
      dateRange: 'lastYear', includePlatform: true, includeShielded: true, now,
    })
    expect(lastYear.map((tx) => tx.id)).toEqual([shielded.hash])

    const coreOnly = filterHistoryForExport(merged, platformByHash, {
      dateRange: 'all', includePlatform: false, includeShielded: false, now,
    })
    expect(coreOnly.map((tx) => tx.id)).toEqual([core.id])

    const custom = filterHistoryForExport(merged, platformByHash, {
      dateRange: 'custom', customStart: '2026-03-15', customEnd: '2026-03-15', includePlatform: true, includeShielded: true, now,
    })
    expect(custom.map((tx) => tx.id)).toEqual([core.id])
  })

  it('computes Core fee on outgoing transactions without prefixing negative amounts', () => {
    const outCore = coreTx({
      id: 'd'.repeat(64),
      direction: 'out',
      title: 'Send',
      amount: 50_000_000n,
      vin: [{ addr: 'XyMine', value: '1.0', n: 0, prevTxId: 'p', prevVout: 0, sequence: 0 }],
      vout: [
        { address: 'XyDest', value: '0.5', n: 0, spentTxId: '', spentIndex: 0, spentHeight: 0 },
        { address: 'XyChange', value: '0.4999', n: 1, spentTxId: '', spentIndex: 0, spentHeight: 0 },
      ],
    })
    const items = mergeWalletTransactions([outCore], [])
    const line = standardTransactionsToCsv(items, undefined).split('\r\n')[1]
    expect(line).toContain(',Core,Classic,Sent,-0.5,0.0001,')
  })

  it('generates deterministic filenames for Standard and Tax CSV exports', () => {
    const now = new Date('2026-04-12T10:00:00.000Z')
    expect(buildExportFileName('standard', 'mainnet', 'all', now)).toBe('dash-transactions-mainnet-2026-04-12.csv')
    expect(buildExportFileName('tax', 'testnet', 'lastYear', now)).toBe('dash-tax-report-testnet-2025-2026-04-12.csv')
    expect(buildExportFileName('tax', null, 'currentYear', now)).toBe('dash-tax-report-wallet-2026-2026-04-12.csv')
  })
})
