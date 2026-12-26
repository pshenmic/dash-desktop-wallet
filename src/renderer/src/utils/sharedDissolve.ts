import type { MasternodeDto, MasternodeHistoryDto, Transaction } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  PENDING_DISSOLVES_STORAGE_PREFIX,
  PENDING_DISSOLVE_TTL_MS,
  REGISTERING_MASTERNODE_STATUS,
} from '@renderer/constants/masternodes'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import type { PendingDissolveEntry, SharedDissolveActorOption } from '@renderer/types/SharedDissolve'
import { isSharedNode, shareRatio } from '@renderer/utils/masternodeNodes'

const listeners = new Set<() => void>()

function storageKey(walletId: string): string {
  return `${PENDING_DISSOLVES_STORAGE_PREFIX}.${walletId}`
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function notifyPendingDissolveListeners(): void {
  listeners.forEach(listener => listener())
}

export function subscribePendingDissolves(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function activePendingDissolves(
  entries: PendingDissolveEntry[],
  backendNodes: MasternodeDto[] | null,
  now = Date.now(),
): PendingDissolveEntry[] {
  const backendHashes = backendNodes != null
    ? new Set(backendNodes.map(node => node.proTxHash.toLowerCase()))
    : null
  return entries.filter(entry =>
    entry != null
    && typeof entry.proTxHash === 'string'
    && typeof entry.txid === 'string'
    && typeof entry.createdAt === 'number'
    && now - entry.createdAt >= 0
    && now - entry.createdAt < PENDING_DISSOLVE_TTL_MS
    && (backendHashes == null || backendHashes.has(entry.proTxHash.toLowerCase())),
  )
}

export function readPendingDissolves(walletId: string, now = Date.now()): PendingDissolveEntry[] {
  const storage = getStorage()
  if (storage == null) return []
  try {
    const raw = storage.getItem(storageKey(walletId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return activePendingDissolves(parsed as PendingDissolveEntry[], null, now)
  } catch {
    return []
  }
}

function writePendingDissolves(walletId: string, entries: PendingDissolveEntry[]): void {
  const storage = getStorage()
  if (storage == null) return
  try {
    if (entries.length === 0) storage.removeItem(storageKey(walletId))
    else storage.setItem(storageKey(walletId), JSON.stringify(entries))
  } catch {
  }
}

export function findPendingDissolve(
  walletId: string,
  proTxHash: string,
  now = Date.now(),
): PendingDissolveEntry | null {
  const target = proTxHash.toLowerCase()
  return readPendingDissolves(walletId, now).find(entry => entry.proTxHash.toLowerCase() === target) ?? null
}

export function recordPendingDissolve(walletId: string, entry: PendingDissolveEntry): void {
  const target = entry.proTxHash.toLowerCase()
  const existing = readPendingDissolves(walletId, entry.createdAt)
    .filter(item => item.proTxHash.toLowerCase() !== target)
  writePendingDissolves(walletId, [entry, ...existing])
  notifyPendingDissolveListeners()
}

export function prunePendingDissolves(
  walletId: string,
  backendNodes: MasternodeDto[],
  now = Date.now(),
): void {
  const existing = readPendingDissolves(walletId, now)
  if (existing.length === 0) return
  const remaining = activePendingDissolves(existing, backendNodes, now)
  if (remaining.length === existing.length) return
  writePendingDissolves(walletId, remaining)
  notifyPendingDissolveListeners()
}

export function applyPendingDissolves(
  nodes: MasternodeDto[],
  entries: PendingDissolveEntry[],
  now = Date.now(),
): MasternodeDto[] {
  const active = activePendingDissolves(entries, null, now)
  if (active.length === 0) return nodes
  const pendingHashes = new Set(active.map(entry => entry.proTxHash.toLowerCase()))
  return nodes.map(node => (
    pendingHashes.has(node.proTxHash.toLowerCase())
      ? { ...node, status: DISSOLVING_MASTERNODE_STATUS }
      : node
  ))
}

export function signableShareActors(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): SharedDissolveActorOption[] {
  const shares = node.shares
  if (shares == null || shares.length === 0) return []
  const totalDuffs = shares.reduce((sum, share) => sum + share.amountDuffs, 0n)
  const result: SharedDissolveActorOption[] = []
  for (let actorIndex = 0; actorIndex < shares.length; actorIndex++) {
    const share = shares[actorIndex]
    const isWalletDerived = share.keyIndex != null || (walletAddresses?.has(share.ownerAddress) ?? false)
    const isImportedSignable = share.imported && share.canSign
    if (!isWalletDerived && !isImportedSignable) continue
    result.push({
      actorIndex,
      ownerAddress: share.ownerAddress,
      amountDuffs: share.amountDuffs,
      ratio: shareRatio(share.amountDuffs, totalDuffs),
      origin: isWalletDerived ? 'wallet' : 'imported',
    })
  }
  return result
}

export function resolveActingShare(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): SharedDissolveActorOption | null {
  return signableShareActors(node, walletAddresses)[0] ?? null
}

export function isHistoryDissolved(history: MasternodeHistoryDto | null | undefined): boolean {
  if (history == null) return false
  return history.providerTransactions.some(tx => tx.type.trim().toUpperCase() === 'PROVIDER_DISSOLVE')
}

export function isCollateralSpentInTransactions(
  node: Pick<MasternodeDto, 'collateralTxid' | 'collateralVout'>,
  coreTxs: ReadonlyArray<Pick<Transaction, 'vin' | 'type'>>,
): boolean {
  const collateralTxid = node.collateralTxid?.trim().toLowerCase() ?? ''
  if (collateralTxid === '' || node.collateralVout == null) return false
  return coreTxs.some(tx =>
    Array.isArray(tx.vin) && tx.vin.some(input =>
      typeof input.prevTxId === 'string'
      && input.prevTxId.trim().toLowerCase() === collateralTxid
      && input.prevVout === node.collateralVout,
    ),
  )
}

export function canDissolveSharedNode(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  if (
    !isSharedNode(node)
    || node.status === REGISTERING_MASTERNODE_STATUS
    || node.status === DISSOLVING_MASTERNODE_STATUS
    || node.status === DISSOLVED_MASTERNODE_STATUS
  ) {
    return false
  }
  if (node.shares == null || node.shares.length === 0) return true
  return signableShareActors(node, walletAddresses).length > 0
}

export function dissolveSharedNodeDisabledReason(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): string | undefined {
  if (!isSharedNode(node) || canDissolveSharedNode(node, walletAddresses)) return undefined
  if (node.status === DISSOLVED_MASTERNODE_STATUS) return NODE_DETAIL_COPY.dissolvedDisabledReason
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingRegistrationSecondary
  if (node.status === DISSOLVING_MASTERNODE_STATUS) return DISSOLVE_SHARED_COPY.pendingDissolutionReason
  return DISSOLVE_SHARED_COPY.shareOwnerKeyRequired
}
