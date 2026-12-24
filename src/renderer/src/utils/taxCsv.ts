import type { Network, PlatformTransaction, TaxCategory, TransactionNoteDto } from '@renderer/api/types'
import {
  SHIELDED_PLATFORM_TX_TYPES,
  TAX_CATEGORY_LABELS,
  type ExportDateRange,
  type ExportFormat,
} from '@renderer/constants/transactionNotes'
import type { WalletHistoryItem, WalletTxItem } from '@renderer/types/WalletTransaction'
import { creditsToDash, creditsToDuffs, dashToDuffs, davToDash } from './balance'
import { escapeCsvField, formatCsvRow } from './csv'
import { fiatFractionDigits } from './fiat'

export interface ExportFilterOptions {
  dateRange: ExportDateRange
  customStart?: string
  customEnd?: string
  includePlatform: boolean
  includeShielded: boolean
  now?: Date
}

export interface ExportCsvOptions {
  fiatRate?: number | null
  fiatCurrency?: string | null
  platformByHash?: ReadonlyMap<string, PlatformTransaction>
}

export interface ExportSummaryCounts {
  total: number
  core: number
  platform: number
  shielded: number
}

const STANDARD_CSV_HEADER = [
  'Date (ISO-8601)',
  'Chain',
  'Type',
  'Direction',
  'Amount (DASH)',
  'Fee (DASH)',
  'Address',
  'Transaction ID',
  'Status',
  'Confirmations',
  'Block Height',
  'Tax Category',
  'Note',
]

const TAX_CSV_HEADER = [
  'Date (ISO-8601)',
  'Chain',
  'Type',
  'Received Amount (DASH)',
  'Sent Amount (DASH)',
  'Fee (DASH)',
  'Fiat Value',
  'Fiat Currency',
  'Tax Category',
  'Transaction ID',
  'Note',
]

export function isShieldedPlatformType(type: string): boolean {
  return SHIELDED_PLATFORM_TX_TYPES.has(type.trim().toUpperCase())
}

function getChainLabel(
  item: Pick<WalletHistoryItem, 'kind' | 'id'>,
  platformByHash?: ReadonlyMap<string, PlatformTransaction>,
): 'Core' | 'Platform' | 'Shielded' {
  if (item.kind === 'core') return 'Core'
  const raw = platformByHash?.get(item.id.toLowerCase())
  if (raw && isShieldedPlatformType(raw.type)) return 'Shielded'
  return 'Platform'
}

export function getTaxCategoryLabel(category: TaxCategory | null | undefined): string {
  return category ? TAX_CATEGORY_LABELS[category] : ''
}

export function inferDefaultTaxCategory(
  item: Pick<WalletHistoryItem, 'kind' | 'direction' | 'internalTransfer' | 'typeLabel' | 'type'>,
): TaxCategory | null {
  if (item.internalTransfer) return 'transfer'
  if (item.kind === 'core') {
    if (item.type === 'core:COINBASE') return 'mining'
    if (item.direction === 'in') return 'income'
    if (item.direction === 'out') return 'expense'
    return null
  }
  const rawPlatformType = item.type?.startsWith('platform:')
    ? item.type.slice('platform:'.length)
    : ''
  if (rawPlatformType && isShieldedPlatformType(rawPlatformType)) return 'transfer'
  if (item.direction === 'in') return 'income'
  if (item.direction === 'out') return 'expense'
  return null
}

export function resolveTaxCategory(
  item: Pick<WalletHistoryItem, 'kind' | 'direction' | 'internalTransfer' | 'typeLabel' | 'type'>,
  noteEntry: Pick<TransactionNoteDto, 'taxCategory'> | null | undefined,
): TaxCategory | null {
  return noteEntry?.taxCategory ?? inferDefaultTaxCategory(item)
}

function parseLocalDateStart(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d, 0, 0, 0, 0)
}

function parseLocalDateEnd(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d, 23, 59, 59, 999)
}

function resolveDateBounds(options: ExportFilterOptions): { start: Date | null; end: Date | null } {
  const now = options.now ?? new Date()
  const year = now.getFullYear()
  switch (options.dateRange) {
    case 'all':
      return { start: null, end: null }
    case 'currentYear':
      return {
        start: new Date(year, 0, 1, 0, 0, 0, 0),
        end: new Date(year, 11, 31, 23, 59, 59, 999),
      }
    case 'lastYear':
      return {
        start: new Date(year - 1, 0, 1, 0, 0, 0, 0),
        end: new Date(year - 1, 11, 31, 23, 59, 59, 999),
      }
    case 'custom':
      return {
        start: parseLocalDateStart(options.customStart),
        end: parseLocalDateEnd(options.customEnd),
      }
  }
}

export function filterHistoryForExport(
  items: readonly WalletHistoryItem[],
  platformByHash: ReadonlyMap<string, PlatformTransaction> | undefined,
  options: ExportFilterOptions,
): WalletHistoryItem[] {
  const { start, end } = resolveDateBounds(options)
  const hasDateBound = start !== null || end !== null

  return items.filter((item) => {
    if (item.kind === 'platform') {
      const raw = platformByHash?.get(item.id.toLowerCase())
      const shielded = raw
        ? isShieldedPlatformType(raw.type)
        : (item.type?.startsWith('platform:') && isShieldedPlatformType(item.type.slice('platform:'.length)))
      if (shielded && !options.includeShielded) return false
      if (!shielded && !options.includePlatform) return false
    }

    if (hasDateBound) {
      if (item.date === null) return false
      const time = item.date.getTime()
      if (start !== null && time < start.getTime()) return false
      if (end !== null && time > end.getTime()) return false
    }

    return true
  })
}

export function summarizeExportRows(
  items: readonly WalletHistoryItem[],
  platformByHash?: ReadonlyMap<string, PlatformTransaction>,
): ExportSummaryCounts {
  let core = 0
  let platform = 0
  let shielded = 0
  for (const item of items) {
    const chain = getChainLabel(item, platformByHash)
    if (chain === 'Core') core++
    else if (chain === 'Shielded') shielded++
    else platform++
  }
  return { total: items.length, core, platform, shielded }
}

function coreFeeDuffs(tx: WalletTxItem): bigint | null {
  if (tx.internalTransferFee !== undefined) return tx.internalTransferFee
  if (tx.direction !== 'out' || tx.vin.length === 0 || tx.vout.length === 0) return null
  let inputs = 0n
  let outputs = 0n
  for (const input of tx.vin) {
    if (!/^\d+(?:\.\d{1,8})?$/.test(input.value)) return null
    inputs += dashToDuffs(input.value)
  }
  for (const output of tx.vout) {
    if (!/^\d+(?:\.\d{1,8})?$/.test(output.value)) return null
    outputs += dashToDuffs(output.value)
  }
  if (inputs < outputs) return null
  return inputs - outputs
}

function formatAmountDash(item: WalletHistoryItem, signed: boolean): string {
  const abs = item.amount < 0n ? -item.amount : item.amount
  const raw = item.kind === 'platform' ? creditsToDash(abs) : davToDash(abs)
  if (!signed || abs === 0n) return raw
  return item.direction === 'out' ? `-${raw}` : raw
}

function formatFeeDash(
  item: WalletHistoryItem,
  platformByHash?: ReadonlyMap<string, PlatformTransaction>,
): string {
  if (item.kind === 'core' && item.selection.kind === 'core') {
    const fee = coreFeeDuffs(item.selection.transaction)
    return fee !== null && fee > 0n ? davToDash(fee) : ''
  }
  if (item.kind === 'platform') {
    const raw = platformByHash?.get(item.id.toLowerCase())
    if (raw && raw.gasCredits > 0n) return creditsToDash(raw.gasCredits)
  }
  return ''
}

function formatDirection(direction: WalletHistoryItem['direction']): string {
  if (direction === 'in') return 'Received'
  if (direction === 'out') return 'Sent'
  return 'Neutral'
}

export function computeFiatSpotValue(
  duffs: bigint,
  rate: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (!rate || !Number.isFinite(rate) || rate <= 0 || !currency) return ''
  const abs = duffs < 0n ? -duffs : duffs
  const value = (Number(abs) / 100_000_000) * rate
  const digits = fiatFractionDigits(currency)
  return value.toFixed(digits)
}

function itemDuffs(item: WalletHistoryItem): bigint {
  const abs = item.amount < 0n ? -item.amount : item.amount
  return item.kind === 'platform' ? creditsToDuffs(abs) : abs
}

export function standardTransactionsToCsv(
  items: readonly WalletHistoryItem[],
  notes: ReadonlyMap<string, TransactionNoteDto> | undefined,
  options: ExportCsvOptions = {},
): string {
  const lines = [formatCsvRow(STANDARD_CSV_HEADER.map((h) => escapeCsvField(h, true)))]
  for (const item of items) {
    const noteEntry = notes?.get(item.id.toLowerCase())
    const chain = getChainLabel(item, options.platformByHash)
    const txType = item.typeLabel ?? item.title
    const core = item.kind === 'core' && item.selection.kind === 'core' ? item.selection.transaction : null
    const platform = item.kind === 'platform' ? options.platformByHash?.get(item.id.toLowerCase()) : undefined
    const blockHeight = core?.blockHeight ?? platform?.blockHeight ?? null
    const address = item.labelValue ?? ''
    const taxCategoryLabel = getTaxCategoryLabel(noteEntry?.taxCategory)

    lines.push(formatCsvRow([
      escapeCsvField(item.date ? item.date.toISOString() : '', true),
      escapeCsvField(chain, true),
      escapeCsvField(txType),
      escapeCsvField(formatDirection(item.direction), true),
      escapeCsvField(formatAmountDash(item, true), true),
      escapeCsvField(formatFeeDash(item, options.platformByHash), true),
      escapeCsvField(address),
      escapeCsvField(item.id.toLowerCase(), true),
      escapeCsvField(item.status),
      escapeCsvField(core ? String(core.confirmations) : '', true),
      escapeCsvField(blockHeight !== null ? String(blockHeight) : '', true),
      escapeCsvField(taxCategoryLabel, true),
      escapeCsvField(noteEntry?.note ?? ''),
    ]))
  }
  return lines.join('\r\n')
}

export function taxTransactionsToCsv(
  items: readonly WalletHistoryItem[],
  notes: ReadonlyMap<string, TransactionNoteDto> | undefined,
  options: ExportCsvOptions = {},
): string {
  const lines = [formatCsvRow(TAX_CSV_HEADER.map((h) => escapeCsvField(h, true)))]
  const currency = options.fiatRate && options.fiatRate > 0 && options.fiatCurrency
    ? options.fiatCurrency.toUpperCase()
    : ''

  for (const item of items) {
    const noteEntry = notes?.get(item.id.toLowerCase())
    const chain = getChainLabel(item, options.platformByHash)
    const txType = item.typeLabel ?? item.title
    const unsignedAmount = formatAmountDash(item, false)
    const received = item.direction === 'in' && item.amount !== 0n ? unsignedAmount : ''
    const sent = item.direction === 'out' && item.amount !== 0n ? unsignedAmount : ''
    const fiatValue = currency
      ? computeFiatSpotValue(itemDuffs(item), options.fiatRate, options.fiatCurrency)
      : ''
    const resolvedCategory = resolveTaxCategory(item, noteEntry)

    lines.push(formatCsvRow([
      escapeCsvField(item.date ? item.date.toISOString() : '', true),
      escapeCsvField(chain, true),
      escapeCsvField(txType),
      escapeCsvField(received, true),
      escapeCsvField(sent, true),
      escapeCsvField(formatFeeDash(item, options.platformByHash), true),
      escapeCsvField(fiatValue, true),
      escapeCsvField(currency, true),
      escapeCsvField(getTaxCategoryLabel(resolvedCategory), true),
      escapeCsvField(item.id.toLowerCase(), true),
      escapeCsvField(noteEntry?.note ?? ''),
    ]))
  }
  return lines.join('\r\n')
}

export function buildExportFileName(
  format: ExportFormat,
  network: Network | null,
  dateRange: ExportDateRange,
  now: Date = new Date(),
): string {
  const kind = format === 'tax' ? 'tax-report' : 'transactions'
  const net = network ?? 'wallet'
  const stamp = now.toISOString().slice(0, 10)
  const suffix = dateRange === 'currentYear'
    ? `-${now.getFullYear()}`
    : dateRange === 'lastYear'
      ? `-${now.getFullYear() - 1}`
      : ''
  return `dash-${kind}-${net}${suffix}-${stamp}.csv`
}
