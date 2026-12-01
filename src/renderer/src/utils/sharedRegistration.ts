import type {
  ImportedMasternodeKeyDto,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationSignatureDto,
} from '@renderer/api/types'
import {
  MIN_SHARED_TX_HEX_LENGTH,
  PENDING_PREREG_KEYS_STORAGE_PREFIX,
  PENDING_PREREG_KEY_TTL_MS,
  SHARED_WIZARD_COPY,
} from '@renderer/constants/sharedRegistration'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type { PendingPreRegistrationKeyEntry, SharedStageEligibility } from '@renderer/types/SharedRegistration'

export function normalizeSharedTxHex(raw: string): string {
  return raw.trim().replace(/^0x/i, '').replace(/\s+/g, '')
}

export function isPlausibleTxHex(hex: string): boolean {
  return hex.length >= MIN_SHARED_TX_HEX_LENGTH
    && hex.length % 2 === 0
    && /^[0-9a-fA-F]+$/.test(hex)
}

export function canSignSharedStage(
  preview: SharedRegistrationFundingPreviewDto | null,
  stage: SharedRegistrationStage,
): SharedStageEligibility {
  if (preview == null) return { canSign: false, reason: null }
  if (stage === SharedRegistrationStage.Consent) {
    return preview.signableShares.length > 0
      ? { canSign: true, reason: null }
      : { canSign: false, reason: SHARED_WIZARD_COPY.noSignableShares }
  }
  return preview.fundingInputs.length > 0
    ? { canSign: true, reason: null }
    : { canSign: false, reason: SHARED_WIZARD_COPY.noFundingInputs }
}

export function formatConsentSignaturesForCopy(signatures: SharedRegistrationSignatureDto[]): string {
  if (signatures.length === 1) return signatures[0].signature
  return signatures.map(entry => `${entry.shareIndex}: ${entry.signature}`).join('\n')
}

const preregListeners = new Set<() => void>()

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

function notifyPreregListeners(): void {
  preregListeners.forEach(listener => listener())
}

export function subscribePendingPreRegistrationKeys(listener: () => void): () => void {
  preregListeners.add(listener)
  return () => {
    preregListeners.delete(listener)
  }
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
    return parsed.filter((item): item is PendingPreRegistrationKeyEntry =>
      item != null
      && typeof item.role === 'string'
      && typeof item.publicKey === 'string'
      && typeof item.createdAt === 'number'
      && now - item.createdAt >= 0
      && now - item.createdAt < PENDING_PREREG_KEY_TTL_MS,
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
  key: Pick<ImportedMasternodeKeyDto, 'role' | 'publicKey'>,
  now = Date.now(),
): void {
  const existing = readPendingPreRegistrationKeys(walletId, now).filter(
    item => !(item.role === key.role && item.publicKey === key.publicKey),
  )
  writePendingPreRegistrationKeys(walletId, [
    { role: key.role, publicKey: key.publicKey, createdAt: now },
    ...existing,
  ])
  notifyPreregListeners()
}

export function prunePendingPreRegistrationKeys(
  walletId: string,
  currentUnmatched: ImportedMasternodeKeyDto[] | null,
  now = Date.now(),
): void {
  if (currentUnmatched == null) return
  const active = readPendingPreRegistrationKeys(walletId, now)
  if (active.length === 0) return
  const unmatchedSet = new Set(currentUnmatched.map(key => `${key.role}:${key.publicKey}`))
  const next = active.filter(item => unmatchedSet.has(`${item.role}:${item.publicKey}`))
  if (next.length !== active.length) {
    writePendingPreRegistrationKeys(walletId, next)
    notifyPreregListeners()
  }
}

export function filterActiveUnmatchedPreRegistrationKeys(
  unmatched: ImportedMasternodeKeyDto[] | null,
  preregKeys: PendingPreRegistrationKeyEntry[],
): ImportedMasternodeKeyDto[] | null {
  if (unmatched == null || preregKeys.length === 0) return unmatched
  const suppressed = new Set(preregKeys.map(item => `${item.role}:${item.publicKey}`))
  return unmatched.filter(key => !suppressed.has(`${key.role}:${key.publicKey}`))
}
