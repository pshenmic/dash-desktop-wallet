import { ExtraPayload, Script, Transaction, TransactionType, utils as sdkUtils } from 'dash-core-sdk'
import { API } from '@renderer/api'
import type {
  ImportedMasternodeKeyDto,
  Network,
  SharedRegistrationConsentResultDto,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationOutputDto,
  SharedRegistrationPreviewDto,
  SharedRegistrationShareDto,
  SharedRegistrationSignatureDto,
  SignTransactionInputDto,
} from '@renderer/api/types'
import {
  MIN_SHARED_TX_HEX_LENGTH,
  PENDING_PREREG_KEYS_STORAGE_PREFIX,
  PENDING_PREREG_KEY_TTL_MS,
  SHARED_REGISTRATION_ERRORS,
  SHARED_REGISTRATION_NO_PENALTY_WARNING,
  SHARED_WIZARD_COPY,
} from '@renderer/constants/sharedRegistration'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type {
  DecodedSharedRegistrationTx,
  PendingPreRegistrationKeyEntry,
  SharedRegistrationFundingResult,
  SharedStageEligibility,
} from '@renderer/types/SharedRegistration'
import { linkWalletShareOwnersForDiscovery } from '@renderer/utils/sharedOwnerDiscovery'

export function normalizeSharedTxHex(raw: string): string {
  return raw.trim().replace(/^0x/i, '').replace(/\s+/g, '')
}

export function isPlausibleTxHex(hex: string): boolean {
  return hex.length >= MIN_SHARED_TX_HEX_LENGTH
    && hex.length % 2 === 0
    && /^[0-9a-fA-F]+$/.test(hex)
}

export function decodeSharedRegistrationTransaction(
  txHex: string,
  network: Network,
): DecodedSharedRegistrationTx {
  const normalizedHex = normalizeSharedTxHex(txHex)
  const tx = Transaction.fromHex(normalizedHex)
  if (tx.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER || !tx.isSharedRegistration()) {
    throw new Error(SHARED_REGISTRATION_ERRORS.notSharedRegistration)
  }
  const payload = tx.extraPayload as InstanceType<typeof ExtraPayload.ProRegTX>
  const sdkNetwork = sdkUtils.networkValueToEnumValue(network)
  const shares: SharedRegistrationShareDto[] = (payload.shares ?? []).map((share, index) => ({
    index,
    amountDuffs: share.amount,
    ownerAddress: share.getOwnerAddress(sdkNetwork),
    refundAddress: share.scriptRefund.getAddress(sdkNetwork) ?? null,
    rewardAddress: share.scriptReward.getAddress(sdkNetwork) ?? null,
  }))
  const collateralScript = Script.sharedCollateral().hex()
  const collateralOutput = tx.outputs.find(output => output.script.hex() === collateralScript)
  if (collateralOutput == null) {
    throw new Error(SHARED_REGISTRATION_ERRORS.noCollateralOutput)
  }
  const shareSum = shares.reduce((total, share) => total + share.amountDuffs, 0n)
  if (shareSum !== collateralOutput.satoshis) {
    throw new Error(SHARED_REGISTRATION_ERRORS.collateralMismatch(shareSum, collateralOutput.satoshis))
  }
  const outputs: SharedRegistrationOutputDto[] = tx.outputs.map(output => ({
    address: output.getAddress(sdkNetwork) ?? null,
    amountDuffs: output.satoshis,
    collateral: output.script.hex() === collateralScript,
  }))
  return {
    tx,
    payload,
    shares,
    outputs,
    collateralDuffs: collateralOutput.satoshis,
    consentHash: tx.consentHash(),
    warning: (payload.earlyPenalty ?? 0n) === 0n ? SHARED_REGISTRATION_NO_PENALTY_WARNING : null,
  }
}

export async function previewSharedRegistration(
  walletId: string,
  txHex: string,
): Promise<SharedRegistrationFundingPreviewDto> {
  return API.previewSharedMasternodeRegistration(walletId, normalizeSharedTxHex(txHex))
}

export async function signSharedConsent(
  walletId: string,
  txHex: string,
  password: string,
): Promise<SharedRegistrationConsentResultDto> {
  const res = await API.signSharedMasternodeRegistrationConsent(walletId, normalizeSharedTxHex(txHex), password)
  await linkWalletShareOwnersForDiscovery(walletId, res.preview.shares, password).catch(() => {})
  return res
}

export async function signSharedFunding(
  walletId: string,
  txHex: string,
  network: Network,
  password: string,
): Promise<SharedRegistrationFundingResult> {
  const normalizedHex = normalizeSharedTxHex(txHex)
  const decoded = decodeSharedRegistrationTransaction(normalizedHex, network)
  const consents = decoded.payload.joinSigs ?? []
  const unconsented = decoded.shares.findIndex((_, index) => {
    const sig = consents[index]
    return sig == null || !/[1-9a-f]/i.test(sig)
  })
  if (unconsented >= 0) {
    throw new Error(SHARED_REGISTRATION_ERRORS.missingConsent(unconsented))
  }

  const preview = await API.previewSharedMasternodeRegistration(walletId, normalizedHex)
  if (preview.fundingInputs.length === 0) {
    throw new Error(SHARED_REGISTRATION_ERRORS.noFundingInputs)
  }

  const inputsToSign: SignTransactionInputDto[] = preview.fundingInputs.map(input => ({
    inputIndex: input.index,
    address: input.address,
  }))
  const signedHex = await API.signTransaction(walletId, normalizedHex, inputsToSign, password)

  await linkWalletShareOwnersForDiscovery(walletId, preview.shares, password).catch(() => {})
  return {
    preview,
    signedHex,
    signedInputs: preview.fundingInputs.map(input => input.index),
  }
}

export function canSignSharedStage(
  preview: Pick<SharedRegistrationPreviewDto, 'signableShares'> & Pick<SharedRegistrationFundingPreviewDto, 'fundingInputs'> | null,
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
