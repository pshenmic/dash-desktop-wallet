import { bls12_381, bls12_381_Fr } from '@noble/curves/bls12-381.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToNumberBE } from '@noble/curves/utils.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { createBase58check } from '@scure/base'
import type { ImportedMasternodeKeyDto, MasternodeKeyRole, Network, NetworkMasternodeDto } from '@renderer/api/types'
import {
  BLS_SECRET_KEY_HEX_PATTERN,
  DASH_CONF_BLS_PREFIX_PATTERN,
  KEY_LINE_PREFIX_PATTERN,
  KEY_TOKEN_SPLIT_PATTERN,
  KEY_WRAPPER_QUOTES_PATTERN,
  P2PKH_VERSION_BYTES,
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
  ImportableKeyEntry,
  KeyVerificationStatus,
  VerifiedMasternodeMatch,
} from '@renderer/types/MasternodeKeyDetection'

const base58check = createBase58check(sha256)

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
      const dedupeKey = BLS_SECRET_KEY_HEX_PATTERN.test(cleaned) ? cleaned.toLowerCase() : cleaned
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      tokens.push(cleaned)
    }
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
  }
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
  return item.detection.kind === 'bls' || (item.detection.kind === 'wif' && !item.detection.networkMismatch)
}

export function detectedKeyPublicIdentifier(
  detection: Extract<DetectedMasternodeKey, { kind: 'bls' | 'wif' }>,
): string {
  return detection.kind === 'bls' ? detection.publicKey : detection.address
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
    | { kind: 'wif'; address: string; ownerNodes: NetworkMasternodeDto[] | null; votingNodes: NetworkMasternodeDto[] | null },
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
  const deduped = dedupeNetworkMasternodes([params.ownerNodes, params.votingNodes])
  const nodes: VerifiedMasternodeMatch[] = deduped.flatMap((node) => {
    const roles = wifNodeRoles(node, params.address)
    return roles.length > 0 ? [{ node, roles }] : []
  })
  if (nodes.length === 0) return { status: 'unmatched' }
  const roles = VERIFIED_ROLE_ORDER.filter(role => nodes.some(match => match.roles.includes(role)))
  return { status: 'matched', nodes, roles }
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

export function areAllMatchedRolesImported(
  roles: readonly MasternodeKeyRole[],
  pubOrAddr: string,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): boolean {
  return roles.length > 0 && roles.every(role => isRoleAlreadyImportedWithSecret(role, pubOrAddr, importedKeys))
}

export function buildImportableKeyEntries(
  items: readonly DetectedMasternodeKeyItem[],
  verifications: Readonly<Record<string, KeyVerificationStatus>>,
  importedKeys: readonly ImportedMasternodeKeyDto[],
): ImportableKeyEntry[] {
  const entries: ImportableKeyEntry[] = []
  for (const item of items) {
    if (item.detection.kind !== 'bls' && (item.detection.kind !== 'wif' || item.detection.networkMismatch)) continue
    const verification = verifications[item.id]
    if (verification?.status !== 'matched') continue
    const pubOrAddr = detectedKeyPublicIdentifier(item.detection)
    for (const role of verification.roles) {
      if (isRoleAlreadyImportedWithSecret(role, pubOrAddr, importedKeys)) continue
      entries.push({
        keyId: item.id,
        role,
        normalizedKey: item.detection.normalizedKey,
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
    return status == null || status === 'checking' || status === 'syncing'
  })
}
