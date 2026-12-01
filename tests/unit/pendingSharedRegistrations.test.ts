import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportedMasternodeKeyDto, MasternodeDto } from '@renderer/api/types'
import { PENDING_SHARED_TTL_MS } from '@renderer/constants/sharedRegistration'
import type { PendingSharedRegistrationEntry } from '@renderer/types/SharedRegistration'
import {
  dismissPendingSharedRegistration,
  filterActiveUnmatchedImportedKeys,
  prunePendingPreRegistrationKeys,
  prunePendingSharedRegistrations,
  readPendingPreRegistrationKeys,
  readPendingSharedRegistrations,
  recordPendingPreRegistrationKey,
  recordPendingSharedRegistration,
} from '@renderer/utils/pendingSharedRegistrations'

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() { return store.size },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => { store.delete(key) },
    setItem: (key: string, value: string) => { store.set(key, value) },
  }
}

function makeEntry(overrides: Partial<PendingSharedRegistrationEntry> = {}): PendingSharedRegistrationEntry {
  return {
    consentHash: 'ab'.repeat(32),
    nodeType: 'Regular',
    serviceAddress: '203.0.113.10:19999',
    votingAddress: 'yVotingAddr',
    operatorPublicKey: '89'.repeat(48),
    collateralDuffs: 100_000_000_000n,
    ownedDuffs: 20_000_000_000n,
    ownedShareIndices: [0],
    shares: [
      { ownerAddress: 'yOwner0', amountDuffs: 20_000_000_000n },
      { ownerAddress: 'yOwner1', amountDuffs: 80_000_000_000n },
    ],
    stage: 'consent_signed',
    signedInputs: [],
    createdAt: 1_000_000,
    updatedAt: 1_000_000,
    ...overrides,
  }
}

function makeSharedNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'ff'.repeat(32),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'ee'.repeat(32),
    collateralVout: 0,
    collateralAddress: null,
    serviceAddress: '203.0.113.10:19999',
    payeeAddress: null,
    ownerAddress: null,
    votingAddress: 'yVotingAddr',
    operatorPublicKey: '89'.repeat(48),
    ownerKeyIndex: null,
    votingKeyIndex: null,
    operatorKeyIndex: null,
    importedRoles: ['owner'],
    importedSigningRoles: ['owner'],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 0,
    lastPaidTime: 0,
    registeredHeight: 100,
    isShared: true,
    shares: [
      { ownerAddress: 'yOwner0', amountDuffs: 20_000_000_000n, keyIndex: null, imported: true, canSign: true },
      { ownerAddress: 'yOwner1', amountDuffs: 80_000_000_000n, keyIndex: null, imported: false, canSign: false },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', makeMemoryStorage())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pendingSharedRegistrations', () => {
  it('round-trips bigint amounts, upgrades consent_signed to funding_signed, and supports dismiss & TTL expiry', () => {
    const consentEntry = makeEntry({
      consentSignatures: [{ shareIndex: 0, signature: 'sig0==' }],
    })
    recordPendingSharedRegistration('wallet-1', consentEntry)

    const loaded = readPendingSharedRegistrations('wallet-1', 1_001_000)
    expect(loaded).toHaveLength(1)
    expect(loaded[0].collateralDuffs).toBe(100_000_000_000n)
    expect(loaded[0].ownedDuffs).toBe(20_000_000_000n)
    expect(loaded[0].stage).toBe('consent_signed')
    expect(loaded[0].consentSignatures).toEqual([{ shareIndex: 0, signature: 'sig0==' }])

    recordPendingSharedRegistration('wallet-1', makeEntry({
      stage: 'funding_signed',
      signedInputs: [3],
      signedFundingHex: 'deadbeef',
      createdAt: 1_005_000,
      updatedAt: 1_005_000,
    }))
    const upgraded = readPendingSharedRegistrations('wallet-1', 1_006_000)
    expect(upgraded).toHaveLength(1)
    expect(upgraded[0].stage).toBe('funding_signed')
    expect(upgraded[0].signedInputs).toEqual([3])
    expect(upgraded[0].consentSignatures).toEqual([{ shareIndex: 0, signature: 'sig0==' }])
    expect(upgraded[0].signedFundingHex).toBe('deadbeef')
    expect(upgraded[0].createdAt).toBe(1_000_000)

    expect(readPendingSharedRegistrations('wallet-1', 1_005_000 + PENDING_SHARED_TTL_MS + 1)).toEqual([])

    dismissPendingSharedRegistration('wallet-1', consentEntry.consentHash, 1_006_000)
    expect(readPendingSharedRegistrations('wallet-1', 1_006_000)).toEqual([])
  })

  it('prunes pending shared registration once discovered on-chain', () => {
    const entry = makeEntry()
    recordPendingSharedRegistration('wallet-1', entry)

    prunePendingSharedRegistrations('wallet-1', [makeSharedNode({ isShared: false })], 1_001_000)
    expect(readPendingSharedRegistrations('wallet-1', 1_001_000)).toHaveLength(1)

    prunePendingSharedRegistrations('wallet-1', [makeSharedNode()], 1_001_000)
    expect(readPendingSharedRegistrations('wallet-1', 1_001_000)).toEqual([])
  })

  it('suppresses false-positive unmatched imported keys for active pending shared and pre-registration keys', () => {
    const pendingShared = [makeEntry()]
    recordPendingPreRegistrationKey('wallet-1', { role: 'voting', publicKey: 'yManualPreRegVoting', createdAt: 1_000_000 })
    const preregKeys = readPendingPreRegistrationKeys('wallet-1', 1_001_000)

    const unmatched: ImportedMasternodeKeyDto[] = [
      { role: 'owner', publicKey: 'yOwner0', hasPrivateKey: true },
      { role: 'voting', publicKey: 'yManualPreRegVoting', hasPrivateKey: true },
      { role: 'owner', publicKey: 'yStaleRemovedOwner', hasPrivateKey: true },
    ]

    expect(filterActiveUnmatchedImportedKeys(unmatched, pendingShared, preregKeys)).toEqual([
      { role: 'owner', publicKey: 'yStaleRemovedOwner', hasPrivateKey: true },
    ])

    prunePendingPreRegistrationKeys('wallet-1', [{ role: 'owner', publicKey: 'yStaleRemovedOwner', hasPrivateKey: true }], 1_001_000)
    expect(readPendingPreRegistrationKeys('wallet-1', 1_001_000)).toEqual([])
  })
})
