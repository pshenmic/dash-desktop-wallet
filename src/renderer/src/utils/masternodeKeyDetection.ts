import { bls12_381, bls12_381_Fr } from '@noble/curves/bls12-381.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToNumberBE } from '@noble/curves/utils.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { createBase58check } from '@scure/base'
import { bls, utils as sdkUtils } from 'dash-core-sdk'
import type { ImportedMasternodeKeyDto, MasternodeKeyRole, Network, NetworkMasternodeDto } from '@renderer/api/types'
import {
  BLS_PUBLIC_KEY_HEX_PATTERN,
  BLS_SECRET_KEY_HEX_PATTERN,
  DASH_CONF_BLS_PREFIX_PATTERN,
  GENERIC_COLLATERAL_LABELS,
  KEY_DRAFT_ENDS_WITH_SEPARATOR_PATTERN,
  KEY_DRAFT_LINE_BREAK_PATTERN,
  KEY_DRAFT_SEPARATOR_PATTERN,
  KEY_DRAFT_TRAILING_SPACE_PATTERN,
  KEY_HEX_DEDUPE_PATTERN,
  KEY_IMPORT_COPY,
  KEY_LINE_PREFIX_PATTERN,
  KEY_TOKEN_SPLIT_PATTERN,
  KEY_WRAPPER_QUOTES_PATTERN,
  P2PKH_VERSION_BYTES,
  SECP256K1_PUBLIC_KEY_HEX_PATTERN,
  VERIFIED_ROLE_ORDER,
  WIF_COMPRESSED_FLAG,
  WIF_COMPRESSED_LEN,
  WIF_NETWORK_BY_BYTE,
  WIF_UNCOMPRESSED_LEN,
} from '@renderer/constants/masternodeKeys'
import { MANAGE_KEYS_COPY, MASTERNODE_KEY_ROLE_LABELS } from '@renderer/constants/masternodeNodes'
import type {
  DetectedMasternodeKey,
  DetectedMasternodeKeyItem,
  DraftKeyInputUpdate,
  ImportableKeyEntry,
  KeyVerificationStatus,
  PendingShareKeyTarget,
  UnmatchedWifRoleMap,
  ValidDetectedMasternodeKey,
  VerifiedMasternodeMatch,
} from '@renderer/types/MasternodeKeyDetection'

const base58check = createBase58check(sha256)

function keyTokenDedupeId(token: string): string {
  return KEY_HEX_DEDUPE_PATTERN.test(token) ? token.toLowerCase() : token
}

export function normalizePastedMasternodeKey(raw: string): string {
  return raw.trim().replace(DASH_CONF_BLS_PREFIX_PATTERN, '').trim().replace(KEY_WRAPPER_QUOTES_PATTERN, '').trim()
}

export function extractPastedKeyTokens(raw: string): string[] {
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const rawLine of raw.split(/\r?\n/)) {
    const strippedLine = rawLine.trim().replace(KEY_LINE_PREFIX_PATTERN, '').trim()
    if (strippedLine === '') continue
    for (const part of strippedLine.split(KEY_TOKEN_SPLIT_PATTERN)) {
      const cleaned = normalizePastedMasternodeKey(part)
      if (cleaned === '') continue
      const dedupeKey = keyTokenDedupeId(cleaned)
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      tokens.push(cleaned)
    }
  }
  return tokens
}

export function appendUniqueKeyTokens(existing: readonly string[], incoming: readonly string[]): string[] {
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const raw of [...existing, ...incoming]) {
    const cleaned = normalizePastedMasternodeKey(raw)
    if (cleaned === '') continue
    const dedupeKey = keyTokenDedupeId(cleaned)
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    tokens.push(cleaned)
  }
  return tokens
}

function detectBlsKey(normalized: string): DetectedMasternodeKey {
  const normalizedKey = normalized.toLowerCase()
  const secretBytes = hexToBytes(normalizedKey)
  const scalar = bytesToNumberBE(secretBytes)
  if (!bls12_381_Fr.isValidNot0(scalar)) {
    return { kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat }
  }
  const basicBytes = bls12_381.G1.Point.BASE.multiply(scalar).toBytes(true)
  const publicKey = bytesToHex(basicBytes)
  return {
    kind: 'bls',
    normalizedKey,
    role: 'operator',
    publicKey,
    hasSecret: true,
  }
}

function detectBlsPublicKey(normalized: string): DetectedMasternodeKey {
  const normalizedKey = normalized.toLowerCase()
  const bytes = hexToBytes(normalizedKey)
  try {
    const publicKey = bytesToHex(bls.toBasicPublicKey(bytes))
    return {
      kind: 'bls-pub',
      normalizedKey,
      role: 'operator',
      publicKey,
      hasSecret: false,
    }
  } catch {
    try {
      const point = bls12_381.G1.Point.fromBytes(bytes)
      if (point.is0()) {
        return { kind: 'invalid', message: KEY_IMPORT_COPY.invalidKeyOrAddressFormat }
      }
      return {
        kind: 'bls-pub',
        normalizedKey,
        role: 'operator',
        publicKey: normalizedKey,
        hasSecret: false,
      }
    } catch {
      return { kind: 'invalid', message: KEY_IMPORT_COPY.invalidKeyOrAddressFormat }
    }
  }
}

function detectSecp256k1PublicKey(
  normalized: string,
  walletNetwork: Network | null,
): DetectedMasternodeKey {
  const normalizedKey = normalized.toLowerCase()
  const bytes = hexToBytes(normalizedKey)
  try {
    secp256k1.Point.fromBytes(bytes)
  } catch {
    return { kind: 'invalid', message: KEY_IMPORT_COPY.invalidKeyOrAddressFormat }
  }
  const hash = sdkUtils.SHA256RIPEMD160(bytes)
  const address = walletNetwork != null ? sdkUtils.publicKeyHashToAddress(hash, walletNetwork) : null
  return {
    kind: 'pubkey',
    normalizedKey,
    keyNetwork: walletNetwork,
    address,
    networkMismatch: false,
    hasSecret: false,
  }
}

function detectP2pkhAddress(
  normalized: string,
  walletNetwork: Network | null,
): DetectedMasternodeKey | null {
  let addressHash: Uint8Array | undefined
  try {
    addressHash = sdkUtils.addressToPublicKeyHash(normalized)
  } catch {
    return null
  }
  if (addressHash == null || addressHash.byteLength !== 20) return null
  const matchedNetwork = (['mainnet', 'testnet'] as const).find(
    net => sdkUtils.publicKeyHashToAddress(addressHash, net) === normalized,
  )
  if (matchedNetwork == null) return null
  return {
    kind: 'address',
    normalizedKey: normalized,
    keyNetwork: matchedNetwork,
    address: normalized,
    networkMismatch: walletNetwork != null && matchedNetwork !== walletNetwork,
    hasSecret: false,
  }
}

export function detectMasternodePrivateKey(
  raw: string,
  walletNetwork: Network | null,
): DetectedMasternodeKey {
  const normalized = normalizePastedMasternodeKey(raw)
  if (normalized === '') return { kind: 'empty' }

  if (BLS_SECRET_KEY_HEX_PATTERN.test(normalized)) {
    return detectBlsKey(normalized)
  }

  if (BLS_PUBLIC_KEY_HEX_PATTERN.test(normalized)) {
    return detectBlsPublicKey(normalized)
  }

  if (SECP256K1_PUBLIC_KEY_HEX_PATTERN.test(normalized)) {
    return detectSecp256k1PublicKey(normalized, walletNetwork)
  }

  const addressDetection = detectP2pkhAddress(normalized, walletNetwork)
  if (addressDetection != null) return addressDetection

  let decoded: Uint8Array
  try {
    decoded = base58check.decode(normalized)
  } catch {
    return { kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat }
  }

  const keyNetwork = WIF_NETWORK_BY_BYTE[decoded[0]]
  if (keyNetwork == null) {
    return { kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat }
  }

  let compressed: boolean
  if (decoded.length === WIF_UNCOMPRESSED_LEN) {
    compressed = false
  } else if (decoded.length === WIF_COMPRESSED_LEN && decoded[WIF_COMPRESSED_LEN - 1] === WIF_COMPRESSED_FLAG) {
    compressed = true
  } else {
    return { kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat }
  }

  let pubKey: Uint8Array
  try {
    pubKey = secp256k1.getPublicKey(decoded.slice(1, WIF_UNCOMPRESSED_LEN), compressed)
  } catch {
    return { kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat }
  }

  const address = base58check.encode(Uint8Array.of(P2PKH_VERSION_BYTES[keyNetwork], ...ripemd160(sha256(pubKey))))
  const networkMismatch = walletNetwork != null && keyNetwork !== walletNetwork

  return {
    kind: 'wif',
    normalizedKey: normalized,
    keyNetwork,
    address,
    networkMismatch,
    hasSecret: true,
  }
}

export function isOperatorKeyDetection(
  detection: DetectedMasternodeKey,
): detection is Extract<DetectedMasternodeKey, { kind: 'bls' | 'bls-pub' }> {
  return detection.kind === 'bls' || detection.kind === 'bls-pub'
}

export function isOwnerOrVotingKeyDetection(
  detection: DetectedMasternodeKey,
): detection is Extract<DetectedMasternodeKey, { kind: 'wif' | 'address' | 'pubkey' }> {
  return detection.kind === 'wif' || detection.kind === 'address' || detection.kind === 'pubkey'
}

export function isNetworkMismatchDetection(detection: DetectedMasternodeKey): boolean {
  return (detection.kind === 'wif' || detection.kind === 'address') && detection.networkMismatch
}

export function isValidMasternodeKeyDetection(
  detection: DetectedMasternodeKey,
): detection is ValidDetectedMasternodeKey {
  if (detection.kind === 'empty' || detection.kind === 'invalid') return false
  return !isNetworkMismatchDetection(detection)
}

export function detectedNetworkMismatchMessage(keyNetwork: Network, walletNetwork: Network): string {
  return MANAGE_KEYS_COPY.networkMismatchTemplate
    .replace('{keyNetwork}', keyNetwork)
    .replace('{walletNetwork}', walletNetwork)
}

export function importRoleButtonLabel(role: MasternodeKeyRole): string {
  return MANAGE_KEYS_COPY.importRoleButton.replace('{role}', MASTERNODE_KEY_ROLE_LABELS[role])
}

export function countImportableKeys(entries: readonly ImportableKeyEntry[]): number {
  return new Set(entries.map(entry => entry.keyId)).size
}

export function importMatchedKeysButtonLabel(count: number): string {
  if (count <= 0) return MANAGE_KEYS_COPY.importButton
  if (count === 1) return MANAGE_KEYS_COPY.importMatchedSingleButton
  return MANAGE_KEYS_COPY.importMatchedPluralButton.replace('{count}', String(count))
}

export function primaryImportKeysButtonLabel(
  entries: readonly ImportableKeyEntry[],
  verifications: Readonly<Record<string, KeyVerificationStatus>>,
): string {
  const count = countImportableKeys(entries)
  if (count <= 0) return MANAGE_KEYS_COPY.importButton
  const allOnChainMatched = entries.every(entry => verifications[entry.keyId]?.status === 'matched')
  if (allOnChainMatched) return importMatchedKeysButtonLabel(count)
  if (count === 1) return MANAGE_KEYS_COPY.importSingleKeyButton
  return MANAGE_KEYS_COPY.importPluralKeysButton.replace('{count}', String(count))
}

export function detectMasternodePrivateKeys(
  raw: string,
  walletNetwork: Network | null,
): DetectedMasternodeKeyItem[] {
  return extractPastedKeyTokens(raw).flatMap((token, index) => {
    const detection = detectMasternodePrivateKey(token, walletNetwork)
    if (detection.kind === 'empty') return []
    const keyId = detection.kind === 'invalid' ? `invalid:${index}:${token}` : `${detection.kind}:${detection.normalizedKey}`
    return [{ id: keyId, rawToken: token, detection }]
  })
}

export function isValidMasternodeKeyItem(item: DetectedMasternodeKeyItem): boolean {
  return isValidMasternodeKeyDetection(item.detection)
}

export function detectedKeyPublicIdentifier(
  detection: ValidDetectedMasternodeKey,
): string {
  if (isOperatorKeyDetection(detection)) return detection.publicKey
  return detection.address ?? detection.normalizedKey
}

function dedupeNetworkMasternodes(lists: readonly NetworkMasternodeDto[][]): NetworkMasternodeDto[] {
  const byHash = new Map<string, NetworkMasternodeDto>()
  for (const list of lists) {
    for (const node of list) {
      if (!byHash.has(node.proTxHash)) {
        byHash.set(node.proTxHash, node)
      }
    }
  }
  return [...byHash.values()]
}

function wifNodeRoles(node: NetworkMasternodeDto, address: string): MasternodeKeyRole[] {
  const roles: MasternodeKeyRole[] = []
  if (node.ownerAddress === address || (node.shares?.some(share => share.ownerAddress === address) ?? false)) {
    roles.push('owner')
  }
  if (node.votingAddress === address) {
    roles.push('voting')
  }
  return roles
}

export function resolveVerifiedMasternodeMatches(
  params:
    | { kind: 'bls'; operatorNodes: NetworkMasternodeDto[] | null }
    | {
        kind: 'wif'
        address: string | null
        ownerNodes: NetworkMasternodeDto[] | null
        votingNodes: NetworkMasternodeDto[] | null
        pendingShares?: readonly PendingShareKeyTarget[]
      },
): KeyVerificationStatus {
  if (params.kind === 'bls') {
    if (params.operatorNodes == null) return { status: 'syncing' }
    const nodes: VerifiedMasternodeMatch[] = dedupeNetworkMasternodes([params.operatorNodes]).map(node => ({
      node,
      roles: ['operator'],
    }))
    if (nodes.length === 0) return { status: 'unmatched' }
    return { status: 'matched', nodes, roles: ['operator'] }
  }

  if (params.ownerNodes == null || params.votingNodes == null) return { status: 'syncing' }
  if (params.address == null) return { status: 'unmatched' }
  const deduped = dedupeNetworkMasternodes([params.ownerNodes, params.votingNodes])
  const address = params.address
  const nodes: VerifiedMasternodeMatch[] = deduped.flatMap((node) => {
    const roles = wifNodeRoles(node, address)
    return roles.length > 0 ? [{ node, roles }] : []
  })
  if (nodes.length === 0) {
    const matchedShares = (params.pendingShares ?? []).filter(share => share.ownerAddress === address)
    if (matchedShares.length > 0) {
      return {
        status: 'pending-share',
        shareIndices: matchedShares.map(share => share.index),
        roles: ['owner'],
      }
    }
    return { status: 'unmatched' }
  }
  const roles = VERIFIED_ROLE_ORDER.filter(role => nodes.some(match => match.roles.includes(role)))
  return { status: 'matched', nodes, roles }
}

export function isRoleAlreadyImported(
  role: MasternodeKeyRole,
  pubOrAddr: string,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): boolean {
  const target = pubOrAddr.toLowerCase()
  return importedKeys.some(
    key => key.role === role && key.publicKey.toLowerCase() === target,
  )
}

export function isRoleAlreadyImportedWithSecret(
  role: MasternodeKeyRole,
  pubOrAddr: string,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): boolean {
  const target = pubOrAddr.toLowerCase()
  return importedKeys.some(
    key => key.role === role && key.publicKey.toLowerCase() === target && key.hasPrivateKey,
  )
}

export function isRoleAlreadyImportedForMode(
  role: MasternodeKeyRole,
  pubOrAddr: string,
  hasSecret: boolean,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): boolean {
  return hasSecret
    ? isRoleAlreadyImportedWithSecret(role, pubOrAddr, importedKeys)
    : isRoleAlreadyImported(role, pubOrAddr, importedKeys)
}

export function isRoleUpgradeFromWatchOnly(
  role: MasternodeKeyRole,
  pubOrAddr: string,
  hasSecret: boolean,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): boolean {
  if (!hasSecret) return false
  const target = pubOrAddr.toLowerCase()
  return importedKeys.some(
    key => key.role === role && key.publicKey.toLowerCase() === target && !key.hasPrivateKey,
  )
}

export function areAllMatchedRolesImported(
  roles: readonly MasternodeKeyRole[],
  pubOrAddr: string,
  importedKeys: readonly ImportedMasternodeKeyDto[],
  hasSecret = true,
): boolean {
  return roles.length > 0 && roles.every(role => isRoleAlreadyImportedForMode(role, pubOrAddr, hasSecret, importedKeys))
}

export function buildImportableKeyEntries(
  items: readonly DetectedMasternodeKeyItem[],
  verifications: Readonly<Record<string, KeyVerificationStatus>>,
  importedKeys: readonly ImportedMasternodeKeyDto[],
  unmatchedWifRoles: UnmatchedWifRoleMap = {},
): ImportableKeyEntry[] {
  const entries: ImportableKeyEntry[] = []
  for (const item of items) {
    if (!isValidMasternodeKeyDetection(item.detection)) continue
    const verification = verifications[item.id]
    if (verification == null) continue
    const pubOrAddr = detectedKeyPublicIdentifier(item.detection)
    let roles: readonly MasternodeKeyRole[] = []
    if (verification.status === 'matched' || verification.status === 'pending-share') {
      roles = verification.roles
    } else if (verification.status === 'unmatched' || verification.status === 'syncing') {
      roles = [isOperatorKeyDetection(item.detection) ? 'operator' : (unmatchedWifRoles[item.id] ?? 'owner')]
    }
    for (const role of roles) {
      if (isRoleAlreadyImportedForMode(role, pubOrAddr, item.detection.hasSecret, importedKeys)) continue
      entries.push({
        keyId: item.id,
        role,
        normalizedKey: item.detection.normalizedKey,
        hasSecret: item.detection.hasSecret,
      })
    }
  }
  return entries
}

export function hasPendingKeyChecks(
  validItems: readonly DetectedMasternodeKeyItem[],
  verifications: Readonly<Record<string, KeyVerificationStatus>>,
): boolean {
  return validItems.some((item) => {
    const status = verifications[item.id]?.status
    return status == null || status === 'checking'
  })
}

export function processDraftKeyInputChange(
  rawValue: string,
  walletNetwork: Network | null,
): DraftKeyInputUpdate {
  if (KEY_DRAFT_LINE_BREAK_PATTERN.test(rawValue)) {
    const extracted = extractPastedKeyTokens(rawValue)
    return {
      tokensToCommit: extracted,
      draftInput: extracted.length > 0 || rawValue.trim() === '' ? '' : rawValue,
    }
  }

  if (KEY_DRAFT_ENDS_WITH_SEPARATOR_PATTERN.test(rawValue) || KEY_DRAFT_TRAILING_SPACE_PATTERN.test(rawValue)) {
    const extracted = extractPastedKeyTokens(rawValue)
    if (extracted.length > 0) {
      return { tokensToCommit: extracted, draftInput: '' }
    }
    return {
      tokensToCommit: [],
      draftInput: KEY_DRAFT_ENDS_WITH_SEPARATOR_PATTERN.test(rawValue) ? '' : rawValue,
    }
  }

  if (KEY_DRAFT_SEPARATOR_PATTERN.test(rawValue)) {
    const separatorIndex = Math.max(rawValue.lastIndexOf(','), rawValue.lastIndexOf(';'))
    const headTokens = extractPastedKeyTokens(rawValue.slice(0, separatorIndex))
    const tail = rawValue.slice(separatorIndex + 1).trimStart()
    const tailDetection = detectMasternodePrivateKey(tail, walletNetwork)
    if (tailDetection.kind !== 'empty' && tailDetection.kind !== 'invalid') {
      const tailTokens = extractPastedKeyTokens(tail)
      return {
        tokensToCommit: [...headTokens, ...(tailTokens.length > 0 ? tailTokens : [tailDetection.normalizedKey])],
        draftInput: '',
      }
    }
    return { tokensToCommit: headTokens, draftInput: tail }
  }

  const detection = detectMasternodePrivateKey(rawValue, walletNetwork)
  if (detection.kind !== 'empty' && detection.kind !== 'invalid') {
    const extracted = extractPastedKeyTokens(rawValue)
    return {
      tokensToCommit: extracted.length > 0 ? extracted : [detection.normalizedKey],
      draftInput: '',
    }
  }

  return { tokensToCommit: [], draftInput: rawValue }
}

export function shortNetworkMismatchLabel(keyNetwork: Network, kind: 'wif' | 'address' = 'wif'): string {
  if (kind === 'address') {
    return keyNetwork === 'mainnet' ? KEY_IMPORT_COPY.mainnetAddressShort : KEY_IMPORT_COPY.testnetAddressShort
  }
  return keyNetwork === 'mainnet' ? KEY_IMPORT_COPY.mainnetKeyShort : KEY_IMPORT_COPY.testnetKeyShort
}

export function matchedKeyIdentifierLabel(roles: readonly MasternodeKeyRole[]): string {
  const hasOwner = roles.includes('owner')
  const hasVoting = roles.includes('voting')
  if (hasOwner && hasVoting) return KEY_IMPORT_COPY.ownerAndVotingAddressLabel
  if (hasVoting) return KEY_IMPORT_COPY.votingAddressLabel
  return KEY_IMPORT_COPY.ownerAddressLabel
}

export function isRedMasternodeKeyItem(
  item: DetectedMasternodeKeyItem,
  verifications: Readonly<Record<string, KeyVerificationStatus>>,
): boolean {
  if (item.detection.kind === 'invalid') return true
  if (isNetworkMismatchDetection(item.detection)) return true
  return verifications[item.id]?.status === 'error'
}

export function removeInvalidKeysButtonLabel(count: number): string {
  return KEY_IMPORT_COPY.removeInvalidTemplate.replace('{count}', String(count))
}

export function shouldAssignOperatorPayoutLabel(existingLabel: string): boolean {
  const trimmed = existingLabel.trim()
  return trimmed === '' || GENERIC_COLLATERAL_LABELS.includes(trimmed)
}
