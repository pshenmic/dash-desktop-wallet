import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ThemeProvider } from 'dash-ui-kit/react'
import TransactionDetail from '@renderer/components/pages/transactions/TransactionDetail'
import type { WalletTxItem } from '@renderer/types/WalletTransaction'

vi.mock('dash-ui-kit/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('dash-ui-kit/react')>()),
  Identifier: ({ children }: { children?: React.ReactNode }) => React.createElement('span', null, children),
}))
vi.mock('@renderer/contexts/AuthContext', () => ({ useAuth: () => ({ status: { network: null, selectedWalletId: 'wallet' } }) }))
vi.mock('@renderer/hooks/useAdresses', () => ({ useAdresses: () => ({ receiving: [], change: [] }) }))
vi.mock('@renderer/hooks/useFiat', () => ({ useFiat: () => ({ format: () => '$0.00', rateReady: false }) }))
vi.mock('@renderer/hooks/useBalanceVisibility', () => ({ useBalanceVisibility: () => ({ isBalanceVisible: true }) }))
vi.mock('@renderer/api', () => ({ API: { getTransactionByHash: vi.fn() } }))
vi.stubGlobal('React', React)

function makeTx(overrides: Partial<WalletTxItem>): WalletTxItem {
  return {
    id: 'a'.repeat(64),
    status: 'pending',
    confirmations: 0,
    blockHeight: 0,
    size: 225,
    kind: 'core',
    txType: 'CLASSIC',
    typeLabel: 'Classic',
    title: 'Receive',
    subtitleLabel: 'from',
    labelValue: 'ySenderAddress',
    amount: 100_000_000n,
    usdAmount: '0.00',
    date: new Date('2026-11-20T00:00:00Z'),
    direction: 'in',
    vin: [],
    vout: [],
    ...overrides,
  }
}

function renderDetail(tx: WalletTxItem): string {
  return renderToStaticMarkup(
    <ThemeProvider initialTheme={'dark'}>
      <TransactionDetail transaction={tx} onBack={() => {}} />
    </ThemeProvider>
  )
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '')
}

describe('TransactionDetail', () => {
  it('does not render a stray 0 when blockHeight is 0', () => {
    const markup = renderDetail(makeTx({ confirmations: 0, blockHeight: 0 }))
    expect(markup).toContain('Confirmations:')
    expect(markup).not.toContain('LockTime:')
    expect(markup).not.toMatch(/<\/div>0<\/div>/)
    expect(stripTags(markup)).toContain('Confirmations:0')
    expect(stripTags(markup)).not.toContain('Confirmations:00')
  })

  it('does not render LockTime when blockHeight is undefined', () => {
    const markup = renderDetail(makeTx({ confirmations: 0, blockHeight: undefined }))
    expect(markup).toContain('Confirmations:')
    expect(markup).not.toContain('LockTime:')
    expect(markup).not.toMatch(/<\/div>0<\/div>/)
    expect(stripTags(markup)).toContain('Confirmations:0')
    expect(stripTags(markup)).not.toContain('Confirmations:00')
  })

  it('renders LockTime block height when blockHeight is positive', () => {
    const markup = renderDetail(makeTx({ status: 'success', confirmations: 6, blockHeight: 12345 }))
    expect(markup).toContain('Confirmations:')
    expect(markup).toContain('LockTime:')
    expect(markup).toContain('Height')
    expect(stripTags(markup)).toContain('LockTime:12345Height')
  })

  it('renders transaction type in header badge and detail token', () => {
    const assetLock = renderDetail(makeTx({ txType: 'ASSET_LOCK', typeLabel: 'Asset Lock' }))
    expect(stripTags(assetLock)).toContain('Type:Asset Lock')
    expect(assetLock.match(/Asset Lock/g)).toHaveLength(2)

    const proReg = renderDetail(makeTx({ txType: 'PROVIDER_REGISTRATION', typeLabel: 'Provider Registration' }))
    expect(stripTags(proReg)).toContain('Type:Provider Registration')
    expect(proReg.match(/Provider Registration/g)).toHaveLength(2)
  })

  it('renders Unavailable when transaction type is null', () => {
    const markup = renderDetail(makeTx({ txType: null, typeLabel: undefined }))
    expect(stripTags(markup)).toContain('Type:Unavailable')
    expect(markup).not.toContain('Classic')
  })

  it('renders Coinbase label for empty-address coinbase inputs and Unavailable otherwise', () => {
    const emptyInput = { value: '1.5', n: 0, addr: '', prevTxId: '', prevVout: 0, sequence: 0 }

    const coinbase = renderDetail(makeTx({ txType: 'COINBASE', typeLabel: 'Coinbase', vin: [emptyInput] }))
    expect(stripTags(coinbase)).toContain('Inputs:1Coinbase1.5 Dash')

    const nonCoinbase = renderDetail(makeTx({ txType: 'CLASSIC', typeLabel: 'Classic', vin: [emptyInput] }))
    expect(stripTags(nonCoinbase)).toContain('Inputs:1Unavailable1.5 Dash')
  })
})
