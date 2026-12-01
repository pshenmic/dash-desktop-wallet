import type { ImportedMasternodeKeyDto, MasternodeDto, MasternodeKeyRole } from '@renderer/api/types'
import {
  PENDING_PREREG_KEYS_STORAGE_PREFIX,
  PENDING_SHARED_REGISTRATIONS_STORAGE_PREFIX,
  PENDING_SHARED_TTL_MS,
} from '@renderer/constants/sharedRegistration'
import type {
  PendingPreRegistrationKeyEntry,
  PendingSharedRegistrationEntry,
  SerializedPendingSharedRegistrationEntry,
} from '@renderer/types/SharedRegistration'

const listeners = new Set<() => void>()

function registrationsStorageKey(walletId: string): string {
  return `${PENDING_SHARED_REGISTRATIONS_STORAGE_PREFIX}.${walletId}`
}

function preregKeysStorageKey(walletId: string): string {
  return `${PENDING_PREREG_KEYS_STORAGE_PREFIX}.${walletId}`
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function notifyListeners(): void {
  listeners.forEach(listener => listener())
}

export function subscribePendingSharedRegistrations(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function serializeRegistration(entry: PendingSharedRegistrationEntry): SerializedPendingSharedRegistrationEntry {
  return {
    ...entry,
    collateralDuffs: entry.collateralDuffs.toString(),
    ownedDuffs: entry.ownedDuffs.toString(),
    shares: entry.shares.map(share => ({
      ownerAddress: share.ownerAddress,
      amountDuffs: share.amountDuffs.toString(),
    })),
  }
}

function deserializeRegistration(raw: SerializedPendingSharedRegistrationEntry): PendingSharedRegistrationEntry | null {
  try {
    if (typeof raw.consentHash !== 'string' || raw.consentHash === '' || !Array.isArray(raw.shares)) {
      return null
    }
    return {
      consentHash: raw.consentHash,
      nodeType: raw.nodeType === 'Evo' ? 'Evo' : 'Regular',
      serviceAddress: raw.serviceAddress ?? null,
      votingAddress: raw.votingAddress ?? '',
      operatorPublicKey: raw.operatorPublicKey ?? '',
      collateralDuffs: BigInt(raw.collateralDuffs),
      ownedDuffs: BigInt(raw.ownedDuffs),
      ownedShareIndices: Array.isArray(raw.ownedShareIndices) ? raw.ownedShareIndices : [],
      shares: raw.shares.map(share => ({
        ownerAddress: share.ownerAddress,
        amountDuffs: BigInt(share.amountDuffs),
      })),
      stage: raw.stage === 'funding_signed' ? 'funding_signed' : 'consent_signed',
      signedInputs: Array.isArray(raw.signedInputs) ? raw.signedInputs : [],
      consentSignatures: Array.isArray(raw.consentSignatures) ? raw.consentSignatures : undefined,
      signedFundingHex: typeof raw.signedFundingHex === 'string' && raw.signedFundingHex !== '' ? raw.signedFundingHex : null,
      createdAt: Number(raw.createdAt),
      updatedAt: Number(raw.updatedAt),
    }
  } catch {
    return null
  }
}

function sharesMatchNode(
  entryShares: PendingSharedRegistrationEntry['shares'],
  nodeShares: MasternodeDto['shares'],
): boolean {
  if (nodeShares == null || nodeShares.length === 0 || entryShares.length !== nodeShares.length) {
    return false
  }
  const byOwner = new Map<string, bigint>()
  for (const share of nodeShares) {
    byOwner.set(share.ownerAddress, (byOwner.get(share.ownerAddress) ?? 0n) + share.amountDuffs)
  }
  return entryShares.every((share) => {
    const nodeShare = nodeShares.find(
      candidate => candidate.ownerAddress === share.ownerAddress && candidate.amountDuffs === share.amountDuffs,
    )
    return nodeShare != null && (byOwner.get(share.ownerAddress) ?? 0n) > 0n
  })
}

export function matchesDiscoveredSharedNode(
  entry: PendingSharedRegistrationEntry,
  node: MasternodeDto,
): boolean {
  if (node.isShared !== true) return false
  const op = entry.operatorPublicKey.trim().toLowerCase()
  if (op !== '' && node.operatorPublicKey.trim().toLowerCase() === op && node.votingAddress === entry.votingAddress) {
    return true
  }
  return sharesMatchNode(entry.shares, node.shares)
}

export function activePendingSharedRegistrations(
  entries: PendingSharedRegistrationEntry[],
  backendNodes: MasternodeDto[] | null,
  now = Date.now(),
): PendingSharedRegistrationEntry[] {
  const discovered = backendNodes ?? []
  return entries.filter(entry =>
    !discovered.some(node => matchesDiscoveredSharedNode(entry, node))
    && now - entry.updatedAt >= 0
    && now - entry.updatedAt < PENDING_SHARED_TTL_MS,
  )
}

export function readPendingSharedRegistrations(
  walletId: string,
  now = Date.now(),
): PendingSharedRegistrationEntry[] {
  const storage = getStorage()
  if (storage == null) return []
  try {
    const raw = storage.getItem(registrationsStorageKey(walletId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const entries = parsed
      .map(item => deserializeRegistration(item as SerializedPendingSharedRegistrationEntry))
      .filter((item): item is PendingSharedRegistrationEntry => item != null)
    return activePendingSharedRegistrations(entries, null, now)
  } catch {
    return []
  }
}

function writePendingSharedRegistrations(
  walletId: string,
  entries: PendingSharedRegistrationEntry[],
): void {
  const storage = getStorage()
  if (storage == null) return
  try {
    if (entries.length === 0) storage.removeItem(registrationsStorageKey(walletId))
    else storage.setItem(registrationsStorageKey(walletId), JSON.stringify(entries.map(serializeRegistration)))
  } catch {
  }
}

export function recordPendingSharedRegistration(
  walletId: string,
  entry: PendingSharedRegistrationEntry,
): void {
  const existing = readPendingSharedRegistrations(walletId, entry.updatedAt)
  const prev = existing.find(item => item.consentHash === entry.consentHash)
  const merged: PendingSharedRegistrationEntry = prev == null ? entry : {
    ...entry,
    createdAt: Math.min(prev.createdAt, entry.createdAt),
    ownedShareIndices: entry.ownedShareIndices.length > 0 ? entry.ownedShareIndices : prev.ownedShareIndices,
    ownedDuffs: entry.ownedDuffs > 0n ? entry.ownedDuffs : prev.ownedDuffs,
    signedInputs: entry.signedInputs.length > 0 ? entry.signedInputs : prev.signedInputs,
    consentSignatures: entry.consentSignatures != null && entry.consentSignatures.length > 0
      ? entry.consentSignatures
      : prev.consentSignatures,
    signedFundingHex: entry.signedFundingHex ?? prev.signedFundingHex ?? null,
    stage: prev.stage === 'funding_signed' ? 'funding_signed' : entry.stage,
  }
  const rest = existing.filter(item => item.consentHash !== entry.consentHash)
  writePendingSharedRegistrations(walletId, [merged, ...rest])
  notifyListeners()
}

export function dismissPendingSharedRegistration(
  walletId: string,
  consentHash: string,
  now = Date.now(),
): void {
  const existing = readPendingSharedRegistrations(walletId, now)
  const remaining = existing.filter(entry => entry.consentHash !== consentHash)
  if (remaining.length === existing.length) return
  writePendingSharedRegistrations(walletId, remaining)
  notifyListeners()
}

export function prunePendingSharedRegistrations(
  walletId: string,
  backendNodes: MasternodeDto[],
  now = Date.now(),
): void {
  const existing = readPendingSharedRegistrations(walletId, now)
  if (existing.length === 0) return
  const remaining = activePendingSharedRegistrations(existing, backendNodes, now)
  if (remaining.length === existing.length) return
  writePendingSharedRegistrations(walletId, remaining)
  notifyListeners()
}

export function readPendingPreRegistrationKeys(
  walletId: string,
  now = Date.now(),
): PendingPreRegistrationKeyEntry[] {
  const storage = getStorage()
  if (storage == null) return []
  try {
    const raw = storage.getItem(preregKeysStorageKey(walletId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return (parsed as PendingPreRegistrationKeyEntry[]).filter(entry =>
      typeof entry.role === 'string'
      && typeof entry.publicKey === 'string'
      && now - entry.createdAt >= 0
      && now - entry.createdAt < PENDING_SHARED_TTL_MS,
    )
  } catch {
    return []
  }
}

function writePendingPreRegistrationKeys(
  walletId: string,
  entries: PendingPreRegistrationKeyEntry[],
): void {
  const storage = getStorage()
  if (storage == null) return
  try {
    if (entries.length === 0) storage.removeItem(preregKeysStorageKey(walletId))
    else storage.setItem(preregKeysStorageKey(walletId), JSON.stringify(entries))
  } catch {
  }
}

export function recordPendingPreRegistrationKey(
  walletId: string,
  entry: { role: MasternodeKeyRole; publicKey: string; createdAt?: number },
): void {
  const now = entry.createdAt ?? Date.now()
  const existing = readPendingPreRegistrationKeys(walletId, now).filter(
    item => !(item.role === entry.role && item.publicKey.toLowerCase() === entry.publicKey.toLowerCase()),
  )
  writePendingPreRegistrationKeys(walletId, [
    { role: entry.role, publicKey: entry.publicKey, createdAt: now },
    ...existing,
  ])
  notifyListeners()
}

export function prunePendingPreRegistrationKeys(
  walletId: string,
  unmatchedKeys: readonly ImportedMasternodeKeyDto[] | null,
  now = Date.now(),
): void {
  if (unmatchedKeys == null) return
  const existing = readPendingPreRegistrationKeys(walletId, now)
  if (existing.length === 0) return
  const unmatchedSet = new Set(unmatchedKeys.map(k => `${k.role}:${k.publicKey.toLowerCase()}`))
  const remaining = existing.filter(entry => unmatchedSet.has(`${entry.role}:${entry.publicKey.toLowerCase()}`))
  if (remaining.length === existing.length) return
  writePendingPreRegistrationKeys(walletId, remaining)
  notifyListeners()
}

export function filterActiveUnmatchedImportedKeys(
  unmatchedKeys: readonly ImportedMasternodeKeyDto[] | null,
  pendingShared: readonly PendingSharedRegistrationEntry[],
  pendingPreregKeys: readonly PendingPreRegistrationKeyEntry[],
): ImportedMasternodeKeyDto[] | null {
  if (unmatchedKeys == null) return null
  if (pendingShared.length === 0 && pendingPreregKeys.length === 0) return [...unmatchedKeys]

  const suppressed = new Set<string>()
  for (const entry of pendingShared) {
    for (const share of entry.shares) {
      suppressed.add(`owner:${share.ownerAddress.toLowerCase()}`)
    }
    if (entry.votingAddress !== '') {
      suppressed.add(`voting:${entry.votingAddress.toLowerCase()}`)
    }
    if (entry.operatorPublicKey !== '') {
      suppressed.add(`operator:${entry.operatorPublicKey.toLowerCase()}`)
    }
  }
  for (const key of pendingPreregKeys) {
    suppressed.add(`${key.role}:${key.publicKey.toLowerCase()}`)
  }

  return unmatchedKeys.filter(key => !suppressed.has(`${key.role}:${key.publicKey.toLowerCase()}`))
}
