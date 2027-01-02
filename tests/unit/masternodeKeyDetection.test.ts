import { describe, expect, it } from 'vitest'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { PrivateKey } from 'dash-core-sdk'
import type { ImportedMasternodeKeyDto, NetworkMasternodeDto } from '@renderer/api/types'
import { KEY_IMPORT_COPY } from '@renderer/constants/masternodeKeys'
import { MANAGE_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import { blsLegacyHexFromBasicHex } from '@renderer/utils/masternodeBls'
import {
  appendUniqueKeyTokens,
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
  isRedMasternodeKeyItem,
  isRoleAlreadyImported,
  isRoleAlreadyImportedForMode,
  isRoleAlreadyImportedWithSecret,
  isRoleUpgradeFromWatchOnly,
  isValidMasternodeKeyItem,
  matchedKeyIdentifierLabel,
  normalizePastedMasternodeKey,
  primaryImportKeysButtonLabel,
  processDraftKeyInputChange,
  removeInvalidKeysButtonLabel,
  resolveVerifiedMasternodeMatches,
  shortNetworkMismatchLabel,
  shouldAssignOperatorPayoutLabel,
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
    countryCode: null,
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
const compressedPubKeyHex = bytesToHex(secp256k1.getPublicKey(sampleSecretBytes, true))
const uncompressedPubKeyHex = bytesToHex(secp256k1.getPublicKey(sampleSecretBytes, false))

const sampleBlsHex = '00'.repeat(31) + '01'
const sampleBlsBasicPub = '97f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb'
const sampleBlsLegacyPub = blsLegacyHexFromBasicHex(sampleBlsBasicPub)!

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
      hasSecret: true,
    })
  })

  it('detects Dash P2PKH addresses as watch-only and flags network mismatch', () => {
    expect(detectMasternodePrivateKey(testnetAddress, 'testnet')).toEqual({
      kind: 'address',
      normalizedKey: testnetAddress,
      keyNetwork: 'testnet',
      address: testnetAddress,
      networkMismatch: false,
      hasSecret: false,
    })

    expect(detectMasternodePrivateKey(mainnetAddress, 'testnet')).toEqual({
      kind: 'address',
      normalizedKey: mainnetAddress,
      keyNetwork: 'mainnet',
      address: mainnetAddress,
      networkMismatch: true,
      hasSecret: false,
    })

    expect(shortNetworkMismatchLabel('mainnet', 'address')).toBe('Mainnet address')
    expect(shortNetworkMismatchLabel('testnet', 'address')).toBe('Testnet address')
  })

  it('detects compressed (66-hex) and uncompressed (130-hex) secp256k1 public keys as watch-only', () => {
    expect(detectMasternodePrivateKey(compressedPubKeyHex.toUpperCase(), 'testnet')).toEqual({
      kind: 'pubkey',
      normalizedKey: compressedPubKeyHex,
      keyNetwork: 'testnet',
      address: testnetAddress,
      networkMismatch: false,
      hasSecret: false,
    })

    const uncompressed = detectMasternodePrivateKey(uncompressedPubKeyHex, 'mainnet')
    expect(uncompressed.kind).toBe('pubkey')
    if (uncompressed.kind !== 'pubkey') throw new Error('expected pubkey')
    expect(uncompressed.hasSecret).toBe(false)
    expect(uncompressed.address).toMatch(/^X/)

    const noNetwork = detectMasternodePrivateKey(compressedPubKeyHex, null)
    expect(noNetwork).toEqual({
      kind: 'pubkey',
      normalizedKey: compressedPubKeyHex,
      keyNetwork: null,
      address: null,
      networkMismatch: false,
      hasSecret: false,
    })

    expect(detectMasternodePrivateKey('02' + 'ff'.repeat(32), 'testnet').kind).toBe('invalid')
  })

  it('detects 96-hex BLS public keys in basic and legacy encoding as watch-only operator keys', () => {
    const basicRes = detectMasternodePrivateKey(sampleBlsBasicPub.toUpperCase(), 'testnet')
    expect(basicRes).toEqual({
      kind: 'bls-pub',
      normalizedKey: sampleBlsBasicPub,
      role: 'operator',
      publicKey: sampleBlsBasicPub,
      hasSecret: false,
    })

    const legacyRes = detectMasternodePrivateKey(sampleBlsLegacyPub, 'testnet')
    expect(legacyRes).toEqual({
      kind: 'bls-pub',
      normalizedKey: sampleBlsLegacyPub,
      role: 'operator',
      publicKey: sampleBlsBasicPub,
      hasSecret: false,
    })

    expect(detectMasternodePrivateKey('c0' + '00'.repeat(47), 'testnet').kind).toBe('invalid')
    expect(detectMasternodePrivateKey('00'.repeat(48), 'testnet').kind).toBe('invalid')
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

  it('returns pending-share when WIF matches pending registration shares, and unmatched otherwise', () => {
    expect(resolveVerifiedMasternodeMatches({ kind: 'bls', operatorNodes: [] })).toEqual({ status: 'unmatched' })
    expect(resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [],
      votingNodes: [],
    })).toEqual({ status: 'unmatched' })
    expect(resolveVerifiedMasternodeMatches({
      kind: 'wif',
      address: testnetAddress,
      ownerNodes: [],
      votingNodes: [],
      pendingShares: [{ index: 2, ownerAddress: testnetAddress }],
    })).toEqual({
      status: 'pending-share',
      shareIndices: [2],
      roles: ['owner'],
    })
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
      { keyId: wifItem.id, role: 'voting', normalizedKey: testnetWif, hasSecret: true },
    ])

    expect(isRoleAlreadyImported('voting', testnetAddress, importedKeys)).toBe(true)
    expect(isRoleAlreadyImportedForMode('voting', testnetAddress, false, importedKeys)).toBe(true)
    expect(isRoleAlreadyImportedForMode('voting', testnetAddress, true, importedKeys)).toBe(false)
    expect(isRoleUpgradeFromWatchOnly('voting', testnetAddress, true, importedKeys)).toBe(true)
    expect(isRoleUpgradeFromWatchOnly('voting', testnetAddress, false, importedKeys)).toBe(false)
    expect(isRoleUpgradeFromWatchOnly('owner', testnetAddress, true, importedKeys)).toBe(false)
    expect(areAllMatchedRolesImported(['voting'], testnetAddress, importedKeys, false)).toBe(true)
    expect(areAllMatchedRolesImported(['voting'], testnetAddress, importedKeys, true)).toBe(false)
  })

  it('skips duplicate watch-only entries while allowing signing key upgrades', () => {
    const items = detectMasternodePrivateKeys(`${testnetAddress}\n${sampleBlsBasicPub}\n${testnetWif}`, 'testnet')
    const [addrItem, blsPubItem, wifItem] = items
    const importedKeys: ImportedMasternodeKeyDto[] = [
      { role: 'owner', publicKey: testnetAddress, hasPrivateKey: false },
      { role: 'operator', publicKey: sampleBlsBasicPub, hasPrivateKey: true },
    ]
    const verifications = {
      [addrItem.id]: { status: 'unmatched' as const },
      [blsPubItem.id]: { status: 'unmatched' as const },
      [wifItem.id]: { status: 'unmatched' as const },
    }
    expect(buildImportableKeyEntries(items, verifications, importedKeys)).toEqual([
      { keyId: wifItem.id, role: 'owner', normalizedKey: testnetWif, hasSecret: true },
    ])
  })

  it('tracks pending checking state while allowing syncing and unmatched keys to proceed', () => {
    const items = detectMasternodePrivateKeys(`${testnetWif}\n${mainnetWif}\ngarbage`, 'testnet')
    const valid = items.filter(isValidMasternodeKeyItem)
    expect(valid).toHaveLength(1)

    expect(hasPendingKeyChecks(valid, {})).toBe(true)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'checking' } })).toBe(true)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'syncing' } })).toBe(false)
    expect(hasPendingKeyChecks(valid, { [valid[0].id]: { status: 'unmatched' } })).toBe(false)
    expect(KEY_IMPORT_COPY.noNodeFoundShort).toBe('No node found')
    expect(KEY_IMPORT_COPY.invalidKeyShort).toBe('Invalid key')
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

    const unmatchedWifEntries = buildImportableKeyEntries(
      items,
      {
        [wifItem.id]: { status: 'unmatched' },
        [blsItem.id]: { status: 'unmatched' },
      },
      [],
      { [wifItem.id]: 'voting' },
    )
    expect(unmatchedWifEntries).toEqual([
      { keyId: wifItem.id, role: 'voting', normalizedKey: testnetWif, hasSecret: true },
      { keyId: blsItem.id, role: 'operator', normalizedKey: sampleBlsHex, hasSecret: true },
    ])
    expect(primaryImportKeysButtonLabel(unmatchedWifEntries, {
      [wifItem.id]: { status: 'unmatched' },
      [blsItem.id]: { status: 'unmatched' },
    })).toBe('Import (2) keys')

    const syncingEntries = buildImportableKeyEntries(
      items,
      {
        [wifItem.id]: { status: 'syncing' },
        [blsItem.id]: { status: 'syncing' },
      },
      [],
    )
    expect(syncingEntries).toEqual([
      { keyId: wifItem.id, role: 'owner', normalizedKey: testnetWif, hasSecret: true },
      { keyId: blsItem.id, role: 'operator', normalizedKey: sampleBlsHex, hasSecret: true },
    ])
    expect(primaryImportKeysButtonLabel(syncingEntries, {
      [wifItem.id]: { status: 'syncing' },
      [blsItem.id]: { status: 'syncing' },
    })).toBe('Import (2) keys')

    const pendingShareEntries = buildImportableKeyEntries(
      [wifItem],
      { [wifItem.id]: { status: 'pending-share', shareIndices: [0], roles: ['owner'] } },
      [],
    )
    expect(pendingShareEntries).toEqual([
      { keyId: wifItem.id, role: 'owner', normalizedKey: testnetWif, hasSecret: true },
    ])
    expect(primaryImportKeysButtonLabel(pendingShareEntries, {
      [wifItem.id]: { status: 'pending-share', shareIndices: [0], roles: ['owner'] },
    })).toBe('Import (1) key')
  })
})

describe('token-block helpers and UI label helpers', () => {
  it('appends unique key tokens with normalization and case-insensitive BLS deduplication', () => {
    const existing = [sampleBlsHex.toUpperCase(), testnetWif]
    const incoming = [
      `  masternodeblsprivkey=${sampleBlsHex.toLowerCase()}  `,
      `"${testnetWif}"`,
      '',
      '  ',
      mainnetWif,
    ]
    expect(appendUniqueKeyTokens(existing, incoming)).toEqual([
      sampleBlsHex.toUpperCase(),
      testnetWif,
      mainnetWif,
    ])
  })

  it('commits draft input immediately on valid key, delimiter, or multiline input while keeping partial tails', () => {
    expect(processDraftKeyInputChange('partial-text', 'testnet')).toEqual({
      tokensToCommit: [],
      draftInput: 'partial-text',
    })

    expect(processDraftKeyInputChange(testnetWif, 'testnet')).toEqual({
      tokensToCommit: [testnetWif],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(mainnetWif, 'testnet')).toEqual({
      tokensToCommit: [mainnetWif],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(`masternodeblsprivkey=${sampleBlsHex}`, 'testnet')).toEqual({
      tokensToCommit: [sampleBlsHex],
      draftInput: '',
    })

    expect(processDraftKeyInputChange('bad-token ', 'testnet')).toEqual({
      tokensToCommit: ['bad-token'],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(`${testnetWif}, partial`, 'testnet')).toEqual({
      tokensToCommit: [testnetWif],
      draftInput: 'partial',
    })

    expect(processDraftKeyInputChange(`${testnetWif};${sampleBlsHex}`, 'testnet')).toEqual({
      tokensToCommit: [testnetWif, sampleBlsHex],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(`${testnetWif}\n${mainnetWif}\ngarbage`, 'testnet')).toEqual({
      tokensToCommit: [testnetWif, mainnetWif, 'garbage'],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(testnetAddress, 'testnet')).toEqual({
      tokensToCommit: [testnetAddress],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(compressedPubKeyHex, 'testnet')).toEqual({
      tokensToCommit: [compressedPubKeyHex],
      draftInput: '',
    })

    expect(processDraftKeyInputChange(sampleBlsBasicPub, 'testnet')).toEqual({
      tokensToCommit: [sampleBlsBasicPub],
      draftInput: '',
    })
  })

  it('determines when operator payout address label should be overwritten', () => {
    expect(shouldAssignOperatorPayoutLabel('')).toBe(true)
    expect(shouldAssignOperatorPayoutLabel('   ')).toBe(true)
    expect(shouldAssignOperatorPayoutLabel('Regular masternode collateral')).toBe(true)
    expect(shouldAssignOperatorPayoutLabel('Evonode collateral')).toBe(true)
    expect(shouldAssignOperatorPayoutLabel('My custom payout wallet')).toBe(false)
  })

  it('formats role-specific identifier labels, short mismatch labels, red-item flags, and remove-invalid labels', () => {
    expect(matchedKeyIdentifierLabel(['owner'])).toBe('Owner address')
    expect(matchedKeyIdentifierLabel(['voting'])).toBe('Voting address')
    expect(matchedKeyIdentifierLabel(['owner', 'voting'])).toBe('Owner & voting address')
    expect(Object.keys(KEY_IMPORT_COPY)).not.toContain('operatorPublicKeyLabel')

    expect(shortNetworkMismatchLabel('mainnet')).toBe('Mainnet key')
    expect(shortNetworkMismatchLabel('testnet')).toBe('Testnet key')
    expect(removeInvalidKeysButtonLabel(3)).toBe('Remove invalid (3)')

    const items = detectMasternodePrivateKeys(`${testnetWif}\n${mainnetWif}\ngarbage`, 'testnet')
    const [validItem, mismatchItem, invalidItem] = items
    expect(isRedMasternodeKeyItem(invalidItem, {})).toBe(true)
    expect(isRedMasternodeKeyItem(mismatchItem, {})).toBe(true)
    expect(isRedMasternodeKeyItem(validItem, {})).toBe(false)
    expect(isRedMasternodeKeyItem(validItem, { [validItem.id]: { status: 'checking' } })).toBe(false)
    expect(isRedMasternodeKeyItem(validItem, { [validItem.id]: { status: 'syncing' } })).toBe(false)
    expect(isRedMasternodeKeyItem(validItem, { [validItem.id]: { status: 'unmatched' } })).toBe(false)
    expect(isRedMasternodeKeyItem(validItem, { [validItem.id]: { status: 'pending-share', shareIndices: [0], roles: ['owner'] } })).toBe(false)
    expect(isRedMasternodeKeyItem(validItem, { [validItem.id]: { status: 'error', message: 'RPC failed' } })).toBe(true)
    expect(isRedMasternodeKeyItem(validItem, {
      [validItem.id]: { status: 'matched', nodes: [], roles: ['owner'] },
    })).toBe(false)
  })
})
