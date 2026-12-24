import { describe, it, expect } from 'vitest'
import type { Transaction } from '../../src/renderer/src/api/types'
import {
  coreTransactionsToCsvRows,
  exportTransactionsFileName,
} from '../../src/renderer/src/utils/exportTransactions'

describe('exportTransactions helpers', () => {
  it('maps core transactions into CSV rows', () => {
    const date = new Date('2026-01-15T12:00:00.000Z')
    const core = [
      {
        address: 'yExampleAddress1',
        type: 'CLASSIC',
        direction: 1,
        inAmount: 100000000n,
        outAmount: 0n,
        transferAmount: 100000000n,
        usdAmount: '0',
        date,
        size: 225,
        blockHeight: 12345,
        status: 'Locked',
        walletId: 'w1',
        confirmations: 6,
        txid: 'tx1',
        vin: [],
        vout: [],
        instantLocked: true,
        chainlocked: false,
        isLocal: false,
      },
      {
        address: 'yExampleAddress2',
        type: 'CLASSIC',
        direction: -1,
        inAmount: 0n,
        outAmount: 50000000n,
        transferAmount: 50000000n,
        usdAmount: '0',
        date,
        size: 225,
        blockHeight: 0,
        status: 'Pending',
        walletId: 'w1',
        confirmations: 0,
        txid: 'tx2',
        vin: [],
        vout: [],
        instantLocked: false,
        chainlocked: false,
        isLocal: true,
      },
    ] as Transaction[]

    expect(coreTransactionsToCsvRows(core)).toEqual([
      {
        date,
        direction: 'in',
        amountDuffs: 100000000n,
        address: 'yExampleAddress1',
        txid: 'tx1',
        status: 'Locked',
        confirmations: 6,
        blockHeight: 12345,
      },
      {
        date,
        direction: 'out',
        amountDuffs: 50000000n,
        address: 'yExampleAddress2',
        txid: 'tx2',
        status: 'Pending',
        confirmations: 0,
        blockHeight: 0,
      },
    ])
  })

  it('builds export filename with network and UTC date', () => {
    const date = new Date('2026-06-01T09:30:00.000Z')
    expect(exportTransactionsFileName('testnet', date)).toBe('dash-transactions-testnet-2026-06-01.csv')
    expect(exportTransactionsFileName(null, date)).toBe('dash-transactions-wallet-2026-06-01.csv')
  })
})
