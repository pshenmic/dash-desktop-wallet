import { describe, expect, it } from 'vitest'
import type { MasternodeDto } from '../../src/renderer/src/api/types'
import { resolveDisplayAddressLabel } from '../../src/renderer/src/utils/addressLabels'
import {
  collectMasternodeAddressRoles,
  formatMasternodeRoleLabel,
  isGenericCollateralLabel,
  mergeMasternodeRoleLabels,
} from '../../src/renderer/src/utils/masternodeAddressRoles'

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Evo',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: null,
    serviceAddress: '1.2.3.4:19999',
    countryCode: null,
    payeeAddress: null,
    ownerAddress: null,
    votingAddress: '',
    operatorPublicKey: 'c'.repeat(96),
    ownerKeyIndex: null,
    votingKeyIndex: null,
    operatorKeyIndex: null,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: null,
    lastPaidTime: null,
    registeredHeight: 100,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

describe('collectMasternodeAddressRoles', () => {
  it('collects single roles for collateral, owner, voting, and payout', () => {
    const roles = collectMasternodeAddressRoles([
      makeNode({
        collateralAddress: 'yCollateral',
        ownerAddress: 'yOwner',
        votingAddress: 'yVoting',
        payeeAddress: 'yPayout',
      }),
    ])
    expect(roles.get('yCollateral')).toEqual(['collateral'])
    expect(roles.get('yOwner')).toEqual(['owner'])
    expect(roles.get('yVoting')).toEqual(['voting'])
    expect(roles.get('yPayout')).toEqual(['payout'])
  })

  it('deduplicates and orders multiple roles deterministically across nodes', () => {
    const roles = collectMasternodeAddressRoles([
      makeNode({
        payeeAddress: 'ySharedAddr',
        votingAddress: 'ySharedAddr',
      }),
      makeNode({
        collateralAddress: 'ySharedAddr',
        ownerAddress: 'ySharedAddr',
        payeeAddress: 'ySharedAddr',
      }),
    ])
    expect(roles.get('ySharedAddr')).toEqual(['collateral', 'owner', 'voting', 'payout'])
  })

  it('ignores comma-separated shared payout strings and collects shared owner addresses', () => {
    const roles = collectMasternodeAddressRoles([
      makeNode({
        isShared: true,
        payeeAddress: 'yAlice, yBob',
        shares: [
          { ownerAddress: 'yShareOwner1', amountDuffs: 100_000_000_000n, keyIndex: 0, imported: false, canSign: true },
          { ownerAddress: 'yShareOwner2', amountDuffs: 100_000_000_000n, keyIndex: null, imported: false, canSign: false },
        ],
      }),
    ])
    expect(roles.has('yAlice, yBob')).toBe(false)
    expect(roles.has('yAlice')).toBe(false)
    expect(roles.has('yBob')).toBe(false)
    expect(roles.get('yShareOwner1')).toEqual(['owner'])
    expect(roles.get('yShareOwner2')).toEqual(['owner'])
  })

  it('filters roles to walletAddresses when provided', () => {
    const walletAddresses = new Set(['yCollateral', 'yVoting'])
    const roles = collectMasternodeAddressRoles([
      makeNode({
        collateralAddress: 'yCollateral',
        ownerAddress: 'yExternalOwner',
        votingAddress: 'yVoting',
        payeeAddress: 'yExternalPayout',
      }),
    ], walletAddresses)
    expect(Array.from(roles.keys())).toEqual(['yCollateral', 'yVoting'])
  })
})

describe('formatMasternodeRoleLabel', () => {
  it('formats single roles', () => {
    expect(formatMasternodeRoleLabel(['collateral'])).toBe('Masternode collateral')
    expect(formatMasternodeRoleLabel(['owner'])).toBe('Masternode owner')
    expect(formatMasternodeRoleLabel(['voting'])).toBe('Masternode voting')
    expect(formatMasternodeRoleLabel(['payout'])).toBe('Masternode payout')
  })

  it('formats multiple roles in deterministic capitalized order', () => {
    expect(formatMasternodeRoleLabel(['payout', 'collateral', 'payout'])).toBe('Masternode: Collateral · Payout')
    expect(formatMasternodeRoleLabel(['voting', 'owner'])).toBe('Masternode: Owner · Voting')
  })

  it('returns empty string for empty roles', () => {
    expect(formatMasternodeRoleLabel([])).toBe('')
  })
})

describe('isGenericCollateralLabel', () => {
  it('recognizes default regular and evonode collateral labels case-insensitively', () => {
    expect(isGenericCollateralLabel('Regular masternode collateral')).toBe(true)
    expect(isGenericCollateralLabel('  regular MASTERNODE collateral  ')).toBe(true)
    expect(isGenericCollateralLabel('Evonode collateral')).toBe(true)
    expect(isGenericCollateralLabel('  EVONODE COLLATERAL ')).toBe(true)
  })

  it('returns false for custom labels and blanks', () => {
    expect(isGenericCollateralLabel('Evonode #1')).toBe(false)
    expect(isGenericCollateralLabel('Treasury')).toBe(false)
    expect(isGenericCollateralLabel('')).toBe(false)
    expect(isGenericCollateralLabel(null)).toBe(false)
    expect(isGenericCollateralLabel(undefined)).toBe(false)
  })
})

describe('resolveDisplayAddressLabel', () => {
  it('gives receive request label highest precedence and locks editing', () => {
    expect(resolveDisplayAddressLabel('Custom', '  Invoice #9  ', ['collateral', 'payout'])).toEqual({
      label: 'Invoice #9',
      lockedByReceive: true,
    })
  })

  it('preserves custom user labels over masternode roles', () => {
    expect(resolveDisplayAddressLabel('  My Evonode #1  ', null, ['collateral', 'payout'])).toEqual({
      label: 'My Evonode #1',
      lockedByReceive: false,
    })
  })

  it('overrides generic collateral default labels when masternode roles exist', () => {
    expect(resolveDisplayAddressLabel('Regular masternode collateral', null, ['collateral', 'payout'])).toEqual({
      label: 'Masternode: Collateral · Payout',
      lockedByReceive: false,
    })
    expect(resolveDisplayAddressLabel('Evonode collateral', null, ['collateral'])).toEqual({
      label: 'Masternode collateral',
      lockedByReceive: false,
    })
  })

  it('falls back to existing label when no masternode roles exist', () => {
    expect(resolveDisplayAddressLabel('Evonode collateral', null, [])).toEqual({
      label: 'Evonode collateral',
      lockedByReceive: false,
    })
    expect(resolveDisplayAddressLabel('', null, undefined)).toEqual({
      label: null,
      lockedByReceive: false,
    })
  })
})

describe('mergeMasternodeRoleLabels', () => {
  it('merges receive labels, custom labels, and derived masternode roles without clobbering precedence', () => {
    const receiveLabels = new Map([['yRecv', 'Invoice #1']])
    const receiving = [
      { address: 'yRecv', label: 'Ignored manual' },
      { address: 'yCustom', label: 'Alpha Node' },
      { address: 'yGeneric', label: 'Evonode collateral' },
      { address: 'yBlank', label: null },
    ]
    const change = [{ address: 'yVoting', label: '' }]
    const mnRoles = new Map([
      ['yRecv', ['payout'] as const],
      ['yCustom', ['collateral'] as const],
      ['yGeneric', ['collateral', 'payout'] as const],
      ['yBlank', ['owner'] as const],
      ['yVoting', ['voting'] as const],
    ])
    const merged = mergeMasternodeRoleLabels(
      receiveLabels,
      receiving,
      change,
      new Map(Array.from(mnRoles.entries()).map(([k, v]) => [k, [...v]])),
    )
    expect(merged.get('yRecv')).toBe('Invoice #1')
    expect(merged.get('yCustom')).toBe('Alpha Node')
    expect(merged.get('yGeneric')).toBe('Masternode: Collateral · Payout')
    expect(merged.get('yBlank')).toBe('Masternode owner')
    expect(merged.get('yVoting')).toBe('Masternode voting')
  })
})
