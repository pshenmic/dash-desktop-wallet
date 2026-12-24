import type { PlatformTransaction, TransactionNoteDto } from '@renderer/api/types'
import { TAX_CATEGORY_LABELS } from '@renderer/constants/transactionNotes'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'
import type { TransactionCardAmount, TransactionCardDisplay, TransactionCardItem, WalletHistoryGroup, WalletHistoryItem, WalletHistoryWindow, WalletTxDto, WalletTxItem, WalletTxStatus } from '@renderer/types/WalletTransaction'
import { formatCreationDate } from './date'
import { creditsToDash, creditsToDuffs, dashToDuffs, davToDash } from './balance'
import { mapPlatformTransaction, platformTransactionDateValue } from './platformTransactions'
import { formatTransactionTypeLabel, normalizeTransactionType } from './transactionTypes'

export function transactionCardDisplay(transaction: Pick<TransactionCardItem, 'amount' | 'direction' | 'internalTransferFee'>): TransactionCardDisplay {
  return {
    amount: transaction.internalTransferFee ?? transaction.amount,
    direction: transaction.internalTransferFee !== undefined ? 'out' : transaction.direction,
  }
}

export function formatTransactionCardAmount(transaction: Pick<TransactionCardItem, 'amount' | 'kind'>): TransactionCardAmount {
  if (transaction.kind === 'platform') {
    return { value: creditsToDash(transaction.amount), duffs: creditsToDuffs(transaction.amount) }
  }
  return { value: davToDash(transaction.amount), duffs: transaction.amount }
}

export function groupTransactionsByDay(items: WalletTxItem[]) {
  const map = new Map<string, WalletTxItem[]>()
  for (const tx of items) {
    const key = formatCreationDate(tx.date)
    const transactions = map.get(key) ?? []
    transactions.push(tx)
    map.set(key, transactions)
  }
  return Array.from(map, ([date, transactions]) => ({ date, transactions }))
}

export function mergeWalletTransactions(
  core: WalletTxItem[],
  platform: PlatformTransaction[],
  identities: Pick<IdentityApiDto, 'identifier' | 'usernames'>[] = [],
  notes?: ReadonlyMap<string, TransactionNoteDto>,
): WalletHistoryItem[] {
  const namesById = new Map(identities.map(identity => [identity.identifier, identity.usernames]))
  const transactions: WalletHistoryItem[] = [
    ...core.map<WalletHistoryItem>((tx) => {
      const normalizedType = normalizeTransactionType(tx.txType)
      const noteEntry = notes?.get(tx.id.toLowerCase())
      const taxCategory = noteEntry?.taxCategory ?? null
      const note = noteEntry?.note ?? null
      return {
        ...tx,
        kind: 'core',
        date: platformTransactionDateValue(tx.date),
        type: normalizedType !== null ? `core:${normalizedType}` : null,
        selection: { kind: 'core', transaction: tx },
        note,
        taxCategory,
        searchValues: [
          tx.id,
          tx.txType,
          tx.typeLabel,
          tx.labelValue,
          note,
          taxCategory ? TAX_CATEGORY_LABELS[taxCategory] : null,
          ...tx.vin.map((input) => input.addr),
          ...tx.vout.map((output) => output.address),
        ],
      }
    }),
    ...platform.map<WalletHistoryItem>((tx) => {
      const card = mapPlatformTransaction(tx)
      const trimmedType = tx.type.trim()
      const participants = [...tx.sender, ...tx.recipient].map(participant => participant.source)
      const noteEntry = notes?.get(tx.hash.toLowerCase())
      const taxCategory = noteEntry?.taxCategory ?? null
      const note = noteEntry?.note ?? null
      return {
        ...card,
        kind: 'platform',
        type: trimmedType !== '' ? `platform:${trimmedType}` : null,
        selection: { kind: 'platform', hash: tx.hash },
        note,
        taxCategory,
        searchValues: [
          tx.hash,
          tx.type,
          card.title,
          note,
          taxCategory ? TAX_CATEGORY_LABELS[taxCategory] : null,
          ...participants,
        ],
        searchNames: participants.flatMap(identifier => namesById.get(identifier) ?? []),
      }
    }),
  ]
  return transactions.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0))
}

export function groupWalletHistoryByDay(transactions: WalletHistoryItem[]): WalletHistoryGroup[] {
  const groups = new Map<string, WalletHistoryGroup>()
  for (const transaction of transactions) {
    const date = transaction.date
    const key = date ? formatCreationDate(date) : 'unknown'
    const group = groups.get(key) ?? { date, transactions: [] }
    group.transactions.push(transaction)
    groups.set(key, group)
  }
  return Array.from(groups.values())
}

export function windowWalletHistory(transactions: WalletHistoryItem[], visibleCount: number): WalletHistoryWindow {
  return {
    groups: groupWalletHistoryByDay(transactions.slice(0, visibleCount)),
    hasMore: visibleCount < transactions.length,
    remaining: Math.max(0, transactions.length - visibleCount),
  }
}

function mapWalletTransactionStatus(status: string, confirmations: number): WalletTxStatus {
  if (status === 'Failed' || status === 'Error') return 'failed'
  if (status === 'Locked') return 'success'
  if (confirmations >= 6) return 'success'
  return 'pending'
}

function internalTransferFee(raw: WalletTxDto, ownedAddresses?: ReadonlySet<string>): bigint | null {
  if (raw.vin.length === 0 || raw.vout.length === 0) return null

  let inputAmount = 0n
  let outputAmount = 0n
  let inputsOwned = ownedAddresses !== undefined
  let outputsOwned = ownedAddresses !== undefined
  for (const input of raw.vin) {
    if (input.addr.trim() === '' || !/^\d+(?:\.\d{1,8})?$/.test(input.value)) return null
    const amount = dashToDuffs(input.value)
    if (amount <= 0n) return null
    inputAmount += amount
    inputsOwned &&= ownedAddresses?.has(input.addr) ?? false
  }
  for (const output of raw.vout) {
    if (!/^\d+(?:\.\d{1,8})?$/.test(output.value)) return null
    const amount = dashToDuffs(output.value)
    if (amount === 0n) continue
    outputAmount += amount
    if (output.address.trim() === '') return null
    outputsOwned &&= ownedAddresses?.has(output.address) ?? false
  }
  if (outputAmount === 0n || inputAmount < outputAmount) return null
  if ((!inputsOwned || !outputsOwned) && (raw.inAmount !== inputAmount || raw.outAmount !== outputAmount)) return null
  return inputAmount - outputAmount
}

export function mapWalletTransaction(raw: WalletTxDto, ownedAddresses?: ReadonlySet<string>): WalletTxItem {
  const fee = internalTransferFee(raw, ownedAddresses)
  const direction = raw.direction === 1 ? 'in' : 'out'
  const txType = normalizeTransactionType(raw.type)
  const typeLabel = formatTransactionTypeLabel(txType)

  return {
    id: raw.txid,
    status: mapWalletTransactionStatus(raw.status, raw.confirmations),
    confirmations: raw.confirmations,
    kind: 'core',
    txType,
    ...(typeLabel !== null && { typeLabel }),
    blockHeight: raw.blockHeight,
    size: raw.size,
    title: raw.direction === 1 ? 'Receive' : 'Send',
    ...(fee !== null && { internalTransfer: true, internalTransferFee: fee }),
    subtitleLabel: direction === 'in' ? 'from' : 'to',
    labelValue: direction === 'in' && raw.vin.length > 1 ? `${raw.vin.length} inputs` : raw.address,
    amount: raw.transferAmount,
    usdAmount: raw.usdAmount,
    date: new Date(raw.date),
    direction,
    vin: raw.vin,
    vout: raw.vout,
  }
}
