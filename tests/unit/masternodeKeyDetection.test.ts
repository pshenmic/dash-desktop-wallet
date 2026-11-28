import { describe, expect, it } from 'vitest'
import { PrivateKey } from 'dash-core-sdk'
import type { ImportedMasternodeKeyDto, NetworkMasternodeDto } from '@renderer/api/types'
import { KEY_IMPORT_COPY } from '@renderer/constants/masternodeKeys'
import { MANAGE_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import {
  areAllMatchedRolesImported,
  buildImportableKeyEntries,
  countImportableKeys,
  detectedKeyPublicIdentifier,
  detectedNetworkMismatchMessage,
  detectMasternodePrivateKey,
  detectMasternodePrivateKeys,
  extractPastedKeyTokens,
  hasPendingKeyChecks,
  importMatchedKeysButtonLabel,
  importRoleButtonLabel,
  isRoleAlreadyImportedWithSecret,
  isValidMasternodeKeyItem,
  normalizePastedMasternodeKey,
  resolveVerifiedMasternodeMatches,
} from '@renderer/utils/masternodeKeyDetection'

function makeNetworkNode(overrides: Partial<NetworkMasternodeDto> = {}): NetworkMasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'yCollateralAddr',
    serviceAddress: '203.0.113.10:19999',
    payeeAddress: 'yPayeeAddr',
    ownerAddress: 'yOwnerAddr',
    votingAddress: 'yVotingAddr',
    operatorPublicKey: '89'.repeat(48),
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 0,
    lastPaidTime: 0,
    registeredHeight: null,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

const sampleSecretBytes = Uint8Array.from({ length: 32 }, (_, idx) => idx + 1)
const testnetWif = PrivateKey.fromBytes(sampleSecretBytes, 'testnet', true).toWIF()
const testnetAddress = PrivateKey.fromWIF(testnetWif).getAddress()
const mainnetWif = PrivateKey.fromBytes(sampleSecretBytes, 'mainnet', true).toWIF()
const mainnetAddress = PrivateKey.fromWIF(mainnetWif).getAddress()

const sampleBlsHex = '00'.repeat(31) + '01'

describe('normalizePastedMasternodeKey', () => {
  it('trims whitespace and strips optional dash.conf masternodeblsprivkey prefix', () => {
    expect(normalizePastedMasternodeKey(`  masternodeblsprivkey = ${sampleBlsHex}  `)).toBe(sampleBlsHex)
    expect(normalizePastedMasternodeKey(`  MASTERNODEBLSPRIVKEY=${sampleBlsHex}`)).toBe(sampleBlsHex)
    expect(normalizePastedMasternodeKey(`  ${testnetWif} \n`)).toBe(testnetWif)
  })
})

describe('detectMasternodePrivateKey', () => {
  it('returns empty for whitespace-only input', () => {
    expect(detectMasternodePrivateKey('   ', 'testnet')).toEqual({ kind: 'empty' })
  })

  it('detects 64-hex BLS secret key (with optional prefix) as operator and computes public key', () => {
    const res = detectMasternodePrivateKey(`masternodeblsprivkey=${sampleBlsHex.toUpperCase()}`, 'testnet')
    expect(res.kind).toBe('bls')
    if (res.kind !== 'bls') throw new Error('expected bls')
    expect(res.role).toBe('operator')
    expect(res.normalizedKey).toBe(sampleBlsHex)
    expect(res.publicKey).toMatch(/^97f1d3a73197/)
    expect(res.publicKey).toHaveLength(96)
  })

  it('rejects all-zero 64-hex string as invalid BLS scalar', () => {
    const res = detectMasternodePrivateKey('00'.repeat(32), 'testnet')
    expect(res).toEqual({ kind: 'invalid', message: MANAGE_KEYS_COPY.invalidKeyFormat })
  })

  it('detects testnet WIF and derives exact P2PKH address', () => {
    const res = detectMasternodePrivateKey(testnetWif, 'testnet')
    expect(res).toEqual({
      kind: 'wif',
      normalizedKey: testnetWif,
      keyNetwork: 'testnet',
      address: testnetAddress,
      networkMismatch: false,
    })
  })

  it('flags networkMismatch when pasting mainnet WIF on testnet wallet or vice versa', () => {
    const res = detectMasternodePrivateKey(mainnetWif, 'testnet')
    expect(res.kind).toBe('wif')
    if (res.kind !== 'wif') throw new Error('expected wif')
    expect(res.keyNetwork).toBe('mainnet')
    expect(res.address).toBe(mainnetAddress)
    expect(res.networkMismatch).toBe(true)
    expect(detectedNetworkMismatchMessage('mainnet', 'testnet')).toBe(
      'This key belongs to mainnet, but this wallet is on testnet.',
    )
  })

  it('returns invalid for garbage input and formats import button labels', () => {
    expect(detectMasternodePrivateKey('not-a-valid-key', 'testnet')).toEqual({
      kind: 'invalid',
      message: MANAGE_KEYS_COPY.invalidKeyFormat,
    })
    expect(importRoleButtonLabel('owner')).toBe('Import Owner key')
    expect(importRoleButtonLabel('voting')).toBe('Import Voting key')
    expect(importRoleButtonLabel('operator')).toBe('Import Operator key')
  })

  it('extracts and auto-detects multiple mixed WIF and BLS keys from textarea paste', () => {
    const pasted = [
      `masternodeblsprivkey=${sampleBlsHex.toUpperCase()}`,
      `owner: ${testnetWif}`,
      `${sampleBlsHex}, garbage-token`,
    ].join('\n')
    expect(extractPastedKeyTokens(pasted)).toEqual([sampleBlsHex.toUpperCase(), testnetWif, 'garbage-token'])

    const items = detectMasternodePrivateKeys(pasted, 'testnet')
    expect(items).toHaveLength(3)
    expect(items[0].detection.kind).toBe('bls')
    expect(items[1].detection.kind).toBe('wif')
    expect(items[2].detection.kind).toBe('invalid')
    expect(items.filter(isValidMasternodeKeyItem)).toHaveLength(2)
  })
})

describe('resolveVerifiedMasternodeMatches', () => {
  it('returns syncing when network list has not arrived yet (null)', () => {
    expect(resolveVerifiedMasternodeMatches({ kind: 'bls', operatorNodes: null })).toEqual({ status: 'syncing' })
    expect(resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: null,
      votingNodes: [],
    })).toEqual({ status: 'syncing' })
    expect(resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [],
      votingNodes: null,
    })).toEqual({ status: 'syncing' })
  })

  it('returns unmatched when no masternodes carry the key', () => {
    expect(resolveVerifiedMasternodeMatches({ kind: 'bls', operatorNodes: [] })).toEqual({ status: 'unmatched' })
    expect(resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [],
      votingNodes: [],
    })).toEqual({ status: 'unmatched' })
  })

  it('deduplicates BLS operator nodes by proTxHash', () => {
    const node = makeNetworkNode({ proTxHash: '1'.repeat(64) })
    const status = resolveVerifiedMasternodeMatches({ kind: 'bls', operatorNodes: [node, node] })
    expect(status).toEqual({
      status: 'matched',
      nodes: [{ node, roles: ['operator'] }],
      roles: ['operator'],
    })
  })

  it('derives owner, voting, and shared-owner roles strictly from returned node fields and deduplicates by proTxHash', () => {
    const ownerAndVotingSameNode = makeNetworkNode({
      proTxHash: '1'.repeat(64),
      ownerAddress: testnetAddress,
      votingAddress: testnetAddress,
    })
    const sharedOwnerNode = makeNetworkNode({
      proTxHash: '2'.repeat(64),
      ownerAddress: null,
      votingAddress: 'yOtherVoting',
      isShared: true,
      shares: [{ ownerAddress: testnetAddress, amountDuffs: 50_000_000_000n }],
    })
    const votingOnlyNode = makeNetworkNode({
      proTxHash: '3'.repeat(64),
      ownerAddress: 'yOtherOwner',
      votingAddress: testnetAddress,
    })
    const unrelatedNode = makeNetworkNode({
      proTxHash: '4'.repeat(64),
      ownerAddress: 'yOtherOwner',
      votingAddress: 'yOtherVoting',
    })

    const sameNodeResult = resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [ownerAndVotingSameNode],
      votingNodes: [ownerAndVotingSameNode],
    })
    expect(sameNodeResult).toEqual({
      status: 'matched',
      nodes: [{ node: ownerAndVotingSameNode, roles: ['owner', 'voting'] }],
      roles: ['owner', 'voting'],
    })

    const multiNodeResult = resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [sharedOwnerNode, unrelatedNode],
      votingNodes: [votingOnlyNode],
    })
    expect(multiNodeResult).toEqual({
      status: 'matched',
      nodes: [
        { node: sharedOwnerNode, roles: ['owner'] },
        { node: votingOnlyNode, roles: ['voting'] },
      ],
      roles: ['owner', 'voting'],
    })
  })
})

describe('imported key checks and batch import entries', () => {
  it('treats hasPrivateKey=true as already imported (case-insensitive) and keeps watch-only importable', () => {
    const items = detectMasternodePrivateKeys(`${testnetWif}\n${sampleBlsHex}`, 'testnet')
    const wifItem = items[0]
    const blsItem = items[1]
    if (wifItem.detection.kind !== 'wif' || blsItem.detection.kind !== 'bls') throw new Error('expected wif and bls')

    const blsPub = detectedKeyPublicIdentifier(blsItem.detection)
    const importedKeys: ImportedMasternodeKeyDto[] = [
      { role: 'owner', publicKey: testnetAddress, hasPrivateKey: true },
      { role: 'voting', publicKey: testnetAddress, hasPrivateKey: false },
      { role: 'operator', publicKey: blsPub.toUpperCase(), hasPrivateKey: true },
    ]

    expect(isRoleAlreadyImportedWithSecret('owner', testnetAddress, importedKeys)).toBe(true)
    expect(isRoleAlreadyImportedWithSecret('voting', testnetAddress, importedKeys)).toBe(false)
    expect(isRoleAlreadyImportedWithSecret('operator', blsPub, importedKeys)).toBe(true)

    expect(areAllMatchedRolesImported(['owner', 'voting'], testnetAddress, importedKeys)).toBe(false)
    expect(areAllMatchedRolesImported(['owner'], testnetAddress, importedKeys)).toBe(true)
    expect(areAllMatchedRolesImported(['operator'], blsPub, importedKeys)).toBe(true)

    const verifications = {
      [wifItem.id]: { status: 'matched' as const, nodes: [makeNetworkNode({ ownerAddress: testnetAddress, votingAddress: testnetAddress })].map(node => ({ node, roles: ['owner', 'voting'] as ('owner' | 'voting')[] })), roles: ['owner', 'voting'] as ('owner' | 'voting')[] },
      [blsItem.id]: { status: 'matched' as const, nodes: [{ node: makeNetworkNode({ operatorPublicKey: blsPub }), roles: ['operator'] as ['operator'] }], roles: ['operator'] as ['operator'] },
    }

    expect(buildImportableKeyEntries(items, verifications, importedKeys)).toEqual([
      { keyId: wifItem.id, role: 'voting', normalizedKey: testnetWif },
    ])
  })

  it('tracks pending checking and syncing states for valid keys', () => {
    const items = detectMasternodePrivateKeys(`${testnetWif}\n${mainnetWif}\ngarbage`, 'testnet')
    const valid = items.filter(isValidMasternodeKeyItem)
    expect(valid).toHaveLength(1)

    expect(hasPendingKeyChecks(valid, {})).toBe(true)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'checking' } })).toBe(true)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'syncing' } })).toBe(true)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'unmatched' } })).toBe(false)
    expect(KEY_IMPORT_COPY.noMasternodeFound).toBe('No masternode found for this key')
  })

  it('counts unique importable keys (including dual-role WIF keys) and formats Import matched (N) keys labels', () => {
    const items = detectMasternodePrivateKeys(`${testnetWif}\n${sampleBlsHex}`, 'testnet')
    const wifItem = items[0]
    const blsItem = items[1]
    if (wifItem.detection.kind !== 'wif' || blsItem.detection.kind !== 'bls') throw new Error('expected wif and bls')

    const blsPub = detectedKeyPublicIdentifier(blsItem.detection)
    const verifications = {
      [wifItem.id]: {
        status: 'matched' as const,
        nodes: [{ node: makeNetworkNode({ ownerAddress: testnetAddress, votingAddress: testnetAddress }), roles: ['owner', 'voting'] as ('owner' | 'voting')[] }],
        roles: ['owner', 'voting'] as ('owner' | 'voting')[],
      },
      [blsItem.id]: {
        status: 'matched' as const,
        nodes: [{ node: makeNetworkNode({ operatorPublicKey: blsPub }), roles: ['operator'] as ['operator'] }],
        roles: ['operator'] as ['operator'],
      },
    }

    const dualRoleSingleKeyEntries = buildImportableKeyEntries([wifItem], verifications, [])
    expect(dualRoleSingleKeyEntries).toHaveLength(2)
    expect(countImportableKeys(dualRoleSingleKeyEntries)).toBe(1)
    expect(countImportableKeys([])).toBe(0)

    const twoUniqueKeysEntries = buildImportableKeyEntries(items, verifications, [])
    expect(twoUniqueKeysEntries).toHaveLength(3)
    expect(countImportableKeys(twoUniqueKeysEntries)).toBe(2)

    expect(importMatchedKeysButtonLabel(0)).toBe('Import matched keys')
    expect(importMatchedKeysButtonLabel(1)).toBe('Import matched (1) key')
    expect(importMatchedKeysButtonLabel(2)).toBe('Import matched (2) keys')
    expect(importMatchedKeysButtonLabel(5)).toBe('Import matched (5) keys')
  })
})
