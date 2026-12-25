import { describe, expect, it } from 'vitest'
import { PrivateKey } from 'dash-core-sdk'
import type { ConnectionType, MasternodeDto, MasternodeKeyRole, MasternodeRegistrationDto, MasternodeRegistrationPreviewDto, OwnedMasternodeShareDto, SelectableUtxo } from '@renderer/api/types'
import { DUFFS_PER_DASH } from '@renderer/constants/balance'
import {
  MANAGE_KEYS_COPY,
  MASTERNODE_LIST_COPY,
  MASTERNODE_TYPE_ICON_SIZES,
  MASTERNODE_TYPE_ICON_TONES,
  NODES_TAB_COPY,
  NODE_CARD_COPY,
  NODE_DETAIL_COPY,
  NODE_ROLE_DOT_TONE_CLASSES,
  NODE_ROLE_PILL_TONE_CLASSES,
  REMOVE_IMPORTED_KEYS_COPY,
  UNMATCHED_IMPORTED_KEYS_COPY,
} from '@renderer/constants/masternodeNodes'
import { COMBINE_COLLATERAL_SELECTION, KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID } from '@renderer/constants/masternodeRegistration'
import {
  EVO_MASTERNODE_TYPE,
  MASTERNODES_HEADER_COPY,
  MASTERNODE_STATUS_PILL_CLASSES,
  MASTERNODE_TYPE_PILL_CLASSES,
  REGISTERING_MASTERNODE_STATUS,
  REGULAR_MASTERNODE_TYPE,
  UNKNOWN_MASTERNODE_STATUS,
  UNKNOWN_MASTERNODE_TYPE,
} from '@renderer/constants/masternodes'
import { MasternodeViewMode, NodeSegment, PayoutChoiceKind, RegistrarKeyChoiceKind } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { RegisterWizardDraft } from '@renderer/types/MasternodeRegistrationWizard'
import { classifyVotingMasternodes } from '@renderer/utils/governanceProposals'
import { classifyPlatformVotingMasternodes } from '@renderer/utils/contestedResources'
import {
  buildMasternodeRegistration,
  buildRegistrarUpdate,
  buildServiceUpdate,
  eligibleCollateralUtxos,
  isConfirmingUtxo,
  isPlatformPortInvalid,
  isRoutableIpv4,
  isValidServiceIp,
  isValidServicePort,
  parseOperatorRewardBps,
  resolveCollateralSource,
  resolveRegistrarUpdateDraft,
  resolveRegistrationBroadcastGate,
  resolveSelectedCollateralCoin,
  shouldRetryKeyPreviewWithPlaceholderNodeId,
  splitIpPortInput,
  validateRegistrationWizard,
  validateServiceEndpoint,
} from '@renderer/utils/masternodeActions'
import { createInitialRegisterDraft } from '@renderer/utils/masternodeRegistrationDraft'
import {
  calculateShareSummary,
  calculateTabStakeDuffs,
  canRevokeNode,
  canUpdateNodeRegistrar,
  canUpdateNodeService,
  emptyNodesDescription,
  emptySharedNodesDescription,
  filterNodes,
  formatBlockHeight,
  formatOwnedShareStake,
  formatServiceAddress,
  formatSharePercent,
  formatStakeDashLabel,
  hasRoleInWallet,
  hasUnmatchedRpcOwnerKey,
  hasVotingKey,
  importedKeyRowId,
  importedKeyStatusMessage,
  isActiveMasternode,
  isBannedMasternode,
  isOwnedShare,
  isOwnedSoloNode,
  isSharedNode,
  keyOriginBadge,
  masternodeChainBadge,
  masternodeStatus,
  masternodeStatusPillClass,
  masternodeType,
  masternodeTypeIconToneClass,
  masternodeTypePillClass,
  nodeAccessDisplay,
  nodeCardTitle,
  nodeCollateralDisplay,
  nodeCustomLabel,
  nodeDetailCollateralDisplay,
  nodeImportedKeys,
  nodeLastPaidAgo,
  nodeLastPaidDisplay,
  nodeRolePills,
  nodeRolesLabel,
  nodeSegmentOptions,
  nodeStakeDisplay,
  nodeTypeFilterOptions,
  nodeVotingAccessLabel,
  nodeVotingWeightDisplay,
  nodeWalletRoles,
  parseMasternodeViewMode,
  removeImportedKeysConfirmLabel,
  revokeNodeDisabledReason,
  roleDotToneClass,
  rolePillToneClass,
  shareOriginBadge,
  shareRatio,
  sharedMasternodes,
  sharedOwnershipBadgeText,
  soloMasternodes,
  splitServiceDisplay,
  unmatchedImportedKeysTitle,
  updateRegistrarDisabledReason,
  updateServiceDisabledReason,
} from '@renderer/utils/masternodeNodes'

function dash(amount: number): bigint {
  return BigInt(amount) * DUFFS_PER_DASH
}

function makeShare(overrides: Partial<OwnedMasternodeShareDto> = {}): OwnedMasternodeShareDto {
  const keyIndex = overrides.keyIndex ?? null
  const imported = overrides.imported ?? false
  return {
    ownerAddress: 'XshareOwner',
    amountDuffs: dash(500),
    keyIndex,
    imported,
    canSign: overrides.canSign ?? (keyIndex != null || imported),
    ...overrides,
  }
}

const regularNode: MasternodeDto = {
  proTxHash: 'first',
  type: 'Regular',
  status: 'ENABLED',
  posePenaltyScore: 0,
  collateralTxid: 'collateral',
  collateralVout: 0,
  collateralAddress: 'Xcollateral',
  serviceAddress: '127.0.0.1:9999',
  countryCode: null,
  payeeAddress: 'Xpayee',
  ownerAddress: 'Xowner',
  votingAddress: 'Xvoting',
  operatorPublicKey: 'operator',
  ownerKeyIndex: null,
  votingKeyIndex: 0,
  operatorKeyIndex: null,
  importedRoles: [],
  importedSigningRoles: [],
  platformNodeId: null,
  platformP2PPort: null,
  platformHttpPort: null,
  lastPaidBlock: 0,
  lastPaidTime: 0,
  registeredHeight: null,
  isShared: false,
  shares: null,
}

const otherNode: MasternodeDto = {
  ...regularNode,
  proTxHash: 'second',
  serviceAddress: '192.0.2.1:9999',
  status: 'POSE_BANNED',
  votingKeyIndex: null,
}

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    ...regularNode,
    ...overrides,
  }
}

describe('Masternode display', () => {
  const nodes = [otherNode, regularNode]

  it('filters nodes by Active, Banned, and All statuses', () => {
    const registeringNode = makeNode({ proTxHash: 'registering', status: REGISTERING_MASTERNODE_STATUS })
    const mixed = [otherNode, regularNode, registeringNode]

    expect(filterNodes(mixed, '', NodeSegment.Active)).toEqual([regularNode])
    expect(filterNodes(mixed, '', NodeSegment.Banned)).toEqual([otherNode])
    expect(filterNodes(mixed, '', NodeSegment.All)).toEqual([registeringNode, regularNode, otherNode])
  })

  it('searches the backend service address and ProTxHash', () => {
    expect(filterNodes(nodes, '192.0.2.1', NodeSegment.Banned)).toEqual([otherNode])
    expect(filterNodes(nodes, ' FIRST ', NodeSegment.All)).toEqual([regularNode])
  })

  it('shows unknown statuses and types as returned by the backend', () => {
    expect(masternodeStatus('UNKNOWN')).toEqual({ tone: StatusPillTone.Inactive, label: 'UNKNOWN' })
    expect(masternodeType('FutureType')).toEqual({ variant: 'muted', text: 'FutureType' })
    expect(masternodeStatus('ENABLED')).toEqual({ tone: StatusPillTone.Success, label: 'Active' })
    expect(masternodeStatus('POSE_BANNED')).toEqual({ tone: StatusPillTone.Danger, label: 'PoSe Ban' })
    expect(masternodeType('Regular')).toEqual({ variant: 'muted', text: 'Masternode' })
    expect(masternodeType('Evo')).toEqual({ variant: 'accent', text: 'EvoNode' })
    expect(masternodeChainBadge('Regular').text).toBe('core')
    expect(masternodeChainBadge('Evo').text).toBe('evo')
    expect(formatBlockHeight(123456)).toBe('#123,456')
  })
})

describe('Shared masternode detection and filtering', () => {
  it('identifies shared nodes via isShared or populated shares', () => {
    expect(isSharedNode(makeNode({ isShared: true, shares: null }))).toBe(true)
    expect(isSharedNode(makeNode({ isShared: true, shares: [makeShare()] }))).toBe(true)
    expect(isSharedNode(makeNode({ isShared: false, shares: [makeShare()] }))).toBe(true)
    expect(isSharedNode(makeNode({ isShared: false, shares: null }))).toBe(false)
    expect(isSharedNode(makeNode({ isShared: false, shares: [] }))).toBe(false)
    expect(isSharedNode(makeNode({ isShared: null, shares: null }))).toBe(false)
    expect(isSharedNode(makeNode({ isShared: null, shares: [] }))).toBe(false)
  })

  it('recognizes both votingKeyIndex: 0 and imported voting keys in hasVotingKey', () => {
    const importedVotingNode = makeNode({
      proTxHash: 'alpha',
      votingKeyIndex: null,
      importedRoles: ['voting'],
    })
    const nonVotingImportedNode = makeNode({
      proTxHash: 'zeta',
      votingKeyIndex: null,
      importedRoles: ['owner', 'operator'],
    })

    expect(hasVotingKey(regularNode)).toBe(true)
    expect(hasVotingKey(importedVotingNode)).toBe(true)
    expect(hasVotingKey(nonVotingImportedNode)).toBe(false)
    expect(hasVotingKey(otherNode)).toBe(false)
  })

  it('splits solo and shared masternodes and reports segment counts accurately', () => {
    const sharedIndexed = makeNode({
      proTxHash: 'shared-indexed',
      isShared: true,
      votingKeyIndex: null,
      importedRoles: ['voting'],
      shares: [makeShare({ ownerAddress: 'Xshare1', keyIndex: 0 })],
    })
    const sharedRpc = makeNode({
      proTxHash: 'shared-rpc',
      isShared: true,
      votingKeyIndex: null,
      shares: null,
    })
    const list = [otherNode, sharedRpc, regularNode, sharedIndexed]

    expect(soloMasternodes(list)).toEqual([otherNode, regularNode])
    expect(sharedMasternodes(list)).toEqual([sharedRpc, sharedIndexed])
    expect(nodeSegmentOptions(list, '')).toEqual([
      { value: NodeSegment.All, label: 'All · 4' },
      { value: NodeSegment.Active, label: 'Active · 3' },
      { value: NodeSegment.Banned, label: 'Banned · 1' },
    ])
    expect(nodeSegmentOptions(list, 'shared-rpc')).toEqual([
      { value: NodeSegment.All, label: 'All · 1' },
      { value: NodeSegment.Active, label: 'Active · 1' },
      { value: NodeSegment.Banned, label: 'Banned · 0' },
    ])
  })

  it('searches ownerAddress, payeeAddress, collateralAddress, and shares[].ownerAddress with null fields', () => {
    const sharedWithNulls = makeNode({
      proTxHash: 'shared-nulls',
      serviceAddress: null,
      payeeAddress: null,
      ownerAddress: null,
      collateralAddress: null,
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'XParticipantOne', amountDuffs: dash(500), keyIndex: 0 }),
        makeShare({ ownerAddress: 'XParticipantTwo', amountDuffs: dash(500) }),
      ],
    })
    const soloWithAddresses = makeNode({
      proTxHash: 'solo-addr',
      serviceAddress: null,
      ownerAddress: 'XSoloOwner',
      payeeAddress: 'XSoloPayee',
      collateralAddress: 'XSoloCollateral',
    })
    const sparseNode = makeNode({
      proTxHash: 'sparse-node',
      serviceAddress: null,
      payeeAddress: null,
      ownerAddress: null,
      collateralAddress: null,
      shares: null,
    })
    const list = [sparseNode, soloWithAddresses, sharedWithNulls]

    expect(filterNodes(sharedMasternodes(list), ' participanttwo ', NodeSegment.All)).toEqual([sharedWithNulls])
    expect(filterNodes(list, 'xsoloowner', NodeSegment.All)).toEqual([soloWithAddresses])
    expect(filterNodes(list, 'xsolopayee', NodeSegment.All)).toEqual([soloWithAddresses])
    expect(filterNodes(list, 'xsolocollateral', NodeSegment.All)).toEqual([soloWithAddresses])
    expect(filterNodes(list, 'sparse-node', NodeSegment.All)).toEqual([sparseNode])
    expect(filterNodes(list, 'missing-query', NodeSegment.All)).toEqual([])
  })
})

describe('Share summary and ratio calculations', () => {
  it('computes single wallet share stake (500 Dash of 1000 Dash -> 50%)', () => {
    const zeroIndex = makeShare({ ownerAddress: 'Xzero', amountDuffs: dash(500), keyIndex: 0 })
    const external = makeShare({ ownerAddress: 'Xexternal', amountDuffs: dash(500) })
    expect(isOwnedShare(zeroIndex)).toBe(true)
    const shares = [zeroIndex, external]

    const summary = calculateShareSummary(shares)
    expect(summary).toEqual({
      totalDuffs: dash(1000),
      ownedDuffs: dash(500),
      ownedCount: 1,
      totalCount: 2,
      ownedRatio: 0.5,
    })
    expect(shareRatio(dash(500), dash(1000))).toBe(0.5)
    expect(formatSharePercent(0.5)).toBe('50%')
    expect(formatOwnedShareStake(summary!)).toBe('500 / 1000 Dash (50%)')
  })

  it('aggregates multiple wallet shares from derived and imported keys', () => {
    const derived = makeShare({ ownerAddress: 'Xderived', amountDuffs: dash(200), keyIndex: 1, imported: false })
    const imported = makeShare({ ownerAddress: 'Ximported', amountDuffs: dash(300), keyIndex: null, imported: true })
    const external = makeShare({ ownerAddress: 'Xexternal', amountDuffs: dash(500), keyIndex: null, imported: false })

    expect(isOwnedShare(derived)).toBe(true)
    expect(isOwnedShare(imported)).toBe(true)
    expect(isOwnedShare(external)).toBe(false)

    const summary = calculateShareSummary([derived, imported, external])
    expect(summary).toEqual({
      totalDuffs: dash(1000),
      ownedDuffs: dash(500),
      ownedCount: 2,
      totalCount: 3,
      ownedRatio: 0.5,
    })
    expect(formatOwnedShareStake(summary!)).toBe('500 / 1000 Dash (50%)')
  })

  it('computes fractional Evonode share percentages (250 Dash of 4000 Dash -> 6.25%)', () => {
    const shares = [
      makeShare({ ownerAddress: 'Xevo', amountDuffs: dash(250), keyIndex: 0 }),
      makeShare({ ownerAddress: 'Xrest', amountDuffs: dash(3750) }),
    ]

    const summary = calculateShareSummary(shares)
    expect(summary).toEqual({
      totalDuffs: dash(4000),
      ownedDuffs: dash(250),
      ownedCount: 1,
      totalCount: 2,
      ownedRatio: 0.0625,
    })
    expect(shareRatio(dash(250), dash(4000))).toBe(0.0625)
    expect(formatSharePercent(0.0625)).toBe('6.25%')
    expect(formatOwnedShareStake(summary!)).toBe('250 / 4000 Dash (6.25%)')
  })

  it('handles zero owned shares, zero total duffs, null shares, and empty shares', () => {
    const externalOnly = [
      makeShare({ ownerAddress: 'Xext1', amountDuffs: dash(400) }),
      makeShare({ ownerAddress: 'Xext2', amountDuffs: dash(600) }),
    ]

    const summary = calculateShareSummary(externalOnly)
    expect(summary).toEqual({
      totalDuffs: dash(1000),
      ownedDuffs: 0n,
      ownedCount: 0,
      totalCount: 2,
      ownedRatio: 0,
    })
    expect(formatSharePercent(0)).toBe('0%')
    expect(formatOwnedShareStake(summary!)).toBe('0 / 1000 Dash (0%)')

    expect(shareRatio(dash(100), 0n)).toBe(0)
    expect(calculateShareSummary(null)).toBeNull()
    expect(calculateShareSummary([])).toBeNull()
  })
})

describe('Node access display, roles, badges, and service formatting', () => {
  it('renders nodeAccessDisplay for shared nodes with owned shares (with and without voting key)', () => {
    const withVoting = makeNode({
      isShared: true,
      votingKeyIndex: 0,
      shares: [
        makeShare({ ownerAddress: 'Xwallet', amountDuffs: dash(500), keyIndex: 0 }),
        makeShare({ ownerAddress: 'Xext', amountDuffs: dash(500) }),
      ],
    })
    const withoutVoting = makeNode({
      isShared: true,
      votingKeyIndex: null,
      importedRoles: [],
      shares: [
        makeShare({ ownerAddress: 'Xderived', amountDuffs: dash(200), keyIndex: 1 }),
        makeShare({ ownerAddress: 'Ximported', amountDuffs: dash(300), imported: true }),
        makeShare({ ownerAddress: 'Xext', amountDuffs: dash(500) }),
      ],
    })
    const singleShareWithImportedVoting = makeNode({
      isShared: true,
      votingKeyIndex: null,
      importedRoles: ['voting'],
      shares: [
        makeShare({ ownerAddress: 'XsoloShare', amountDuffs: dash(1000), keyIndex: 0 }),
      ],
    })

    expect(nodeAccessDisplay(withVoting)).toEqual({
      primary: '500 / 1000 Dash (50%)',
      secondary: '1 of 2 shares · Voting',
    })
    expect(nodeAccessDisplay(withoutVoting)).toEqual({
      primary: '500 / 1000 Dash (50%)',
      secondary: '2 of 3 shares',
    })
    expect(nodeAccessDisplay(singleShareWithImportedVoting)).toEqual({
      primary: '1000 / 1000 Dash (100%)',
      secondary: '1 of 1 share · Voting',
    })
  })

  it('renders nodeAccessDisplay for shared nodes with zero owned shares', () => {
    const sharedWithVoting = makeNode({
      isShared: true,
      votingKeyIndex: 2,
      shares: [
        makeShare({ ownerAddress: 'Xext1', amountDuffs: dash(500) }),
        makeShare({ ownerAddress: 'Xext2', amountDuffs: dash(500) }),
      ],
    })
    const sharedWithImportedVoting = makeNode({
      ...sharedWithVoting,
      votingKeyIndex: null,
      importedRoles: ['voting'],
      importedSigningRoles: ['voting'],
    })
    const sharedNoWalletKeys = makeNode({
      ...sharedWithVoting,
      votingKeyIndex: null,
      importedRoles: [],
    })

    expect(nodeAccessDisplay(sharedWithVoting)).toEqual({
      primary: 'Voting',
      secondary: '0 of 2 shares · In this wallet',
    })
    expect(nodeAccessDisplay(sharedWithImportedVoting)).toEqual({
      primary: 'Voting',
      secondary: '0 of 2 shares · Imported key',
    })
    expect(nodeAccessDisplay(sharedNoWalletKeys)).toEqual({
      primary: 'Collateral',
      secondary: '0 of 2 shares · Outside this wallet',
    })
  })

  it('renders nodeAccessDisplay for shared nodes with null shares', () => {
    const sharedNullSharesWalletVoting = makeNode({
      isShared: true,
      shares: null,
      votingKeyIndex: 0,
    })
    const sharedNullSharesImported = makeNode({
      isShared: true,
      shares: null,
      votingKeyIndex: null,
      importedRoles: ['owner', 'voting'],
      importedSigningRoles: ['owner', 'voting'],
    })
    const sharedNullSharesExternal = makeNode({
      isShared: true,
      shares: null,
      votingKeyIndex: null,
      importedRoles: [],
    })

    expect(nodeAccessDisplay(sharedNullSharesWalletVoting)).toEqual({
      primary: 'Voting',
      secondary: 'Shared collateral · In this wallet',
    })
    expect(nodeAccessDisplay(sharedNullSharesImported)).toEqual({
      primary: 'Owner · Voting',
      secondary: 'Shared collateral · Imported key',
    })
    expect(nodeAccessDisplay(sharedNullSharesExternal)).toEqual({
      primary: 'Collateral',
      secondary: 'Shared collateral · Outside this wallet',
    })
  })

  it('renders nodeAccessDisplay and role labels for solo nodes', () => {
    const allRoles = makeNode({
      isShared: false,
      ownerKeyIndex: 0,
      operatorKeyIndex: 1,
      votingKeyIndex: 2,
    })
    const importedVotingOnly = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: ['voting'],
      importedSigningRoles: ['voting'],
    })
    const watchOnlyVoting = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: ['voting'],
      importedSigningRoles: [],
    })
    const collateralOnly = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: [],
    })

    expect(nodeWalletRoles(allRoles)).toEqual(['owner', 'operator', 'voting'])
    expect(nodeRolesLabel(allRoles)).toBe('Owner · Operator · Voting')
    expect(nodeVotingAccessLabel(allRoles)).toBe('In this wallet')
    expect(nodeAccessDisplay(allRoles)).toEqual({
      primary: 'Owner · Operator · Voting',
      secondary: 'In this wallet',
    })

    expect(nodeVotingAccessLabel(importedVotingOnly)).toBe('Imported key')
    expect(nodeAccessDisplay(importedVotingOnly)).toEqual({
      primary: 'Voting',
      secondary: 'Imported key',
    })
    expect(nodeVotingAccessLabel(watchOnlyVoting)).toBe('Imported key (watch-only)')

    expect(nodeRolesLabel(collateralOnly)).toBe('Collateral')
    expect(nodeVotingAccessLabel(collateralOnly)).toBe('Outside this wallet')
    expect(nodeAccessDisplay(collateralOnly)).toEqual({
      primary: 'Collateral',
      secondary: 'Outside this wallet',
    })
  })

  it('resolves shareOriginBadge, keyOriginBadge, and role checks', () => {
    expect(shareOriginBadge(makeShare({ keyIndex: 0, imported: false, canSign: true }))).toEqual({
      variant: 'accent',
      text: 'Wallet key',
    })
    expect(shareOriginBadge(makeShare({ keyIndex: null, imported: true, canSign: true }))).toEqual({
      variant: 'accent',
      text: 'Imported',
    })
    expect(shareOriginBadge(makeShare({ keyIndex: null, imported: true, canSign: false }))).toEqual({
      variant: 'muted',
      text: 'Imported (watch-only)',
    })
    expect(shareOriginBadge(makeShare({ keyIndex: null, imported: false, canSign: false }))).toEqual({
      variant: 'muted',
      text: 'External',
    })

    const mixedRoleNode = makeNode({
      ownerKeyIndex: 0,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['voting'],
      importedSigningRoles: ['voting'],
    })
    const watchOnlyRoleNode = makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['voting'],
      importedSigningRoles: [],
    })

    const shareOwnedOnly = makeNode({
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: [],
      isShared: true,
      shares: [makeShare({ keyIndex: 0 })],
    })

    expect(hasRoleInWallet(mixedRoleNode, 'owner')).toBe(true)
    expect(hasRoleInWallet(mixedRoleNode, 'voting')).toBe(true)
    expect(hasRoleInWallet(mixedRoleNode, 'operator')).toBe(false)
    expect(hasRoleInWallet(shareOwnedOnly, 'owner')).toBe(true)

    expect(keyOriginBadge(mixedRoleNode, 'owner')).toEqual({ variant: 'accent', text: 'Wallet key' })
    expect(keyOriginBadge(mixedRoleNode, 'voting')).toEqual({ variant: 'accent', text: 'Imported' })
    expect(keyOriginBadge(watchOnlyRoleNode, 'voting')).toEqual({ variant: 'muted', text: 'Imported (watch-only)' })
    expect(keyOriginBadge(mixedRoleNode, 'operator')).toEqual({ variant: 'muted', text: 'External' })
  })

  it('formats serviceAddress for null, blank, unassigned 0.0.0.0:0, and valid addresses', () => {
    expect(formatServiceAddress(null)).toBe('Unassigned')
    expect(formatServiceAddress('')).toBe('Unassigned')
    expect(formatServiceAddress('   ')).toBe('Unassigned')
    expect(formatServiceAddress('0.0.0.0:0')).toBe('Unassigned')
    expect(formatServiceAddress('127.0.0.1:9999')).toBe('127.0.0.1:9999')
  })
})

describe('emptyNodesDescription', () => {
  it('shows P2P sync copy only while P2P discovery has not completed', () => {
    expect(emptyNodesDescription('p2p', false)).toBe(NODES_TAB_COPY.p2pSyncing)
    expect(emptyNodesDescription('p2p', true)).toBe(NODES_TAB_COPY.emptyDescription)
  })

  it('shows the RPC-specific empty description regardless of discovery state', () => {
    expect(emptyNodesDescription('rpc', false)).toBe(NODES_TAB_COPY.rpcEmptyDescription)
    expect(emptyNodesDescription('rpc', true)).toBe(NODES_TAB_COPY.rpcEmptyDescription)
  })

  it('keeps P2P syncing, P2P empty, and RPC empty copy distinct', () => {
    expect(new Set([
      NODES_TAB_COPY.p2pSyncing,
      NODES_TAB_COPY.emptyDescription,
      NODES_TAB_COPY.rpcEmptyDescription,
    ]).size).toBe(3)
  })
})

describe('importedKeyStatusMessage', () => {
  it('explains P2P switching only when an RPC owner key matches zero nodes', () => {
    expect(importedKeyStatusMessage([], 'rpc', 'owner')).toBe(MANAGE_KEYS_COPY.keySavedForP2PNotice)
    expect(MANAGE_KEYS_COPY.keySavedForP2PNotice).not.toBe(MANAGE_KEYS_COPY.keyImportedNotice)
  })

  it('reports matched node counts in RPC mode when owner matches nodes or for non-owner roles', () => {
    expect(importedKeyStatusMessage([regularNode], 'rpc', 'owner')).toBe(
      'Masternode key imported (1 node matched)',
    )
    expect(importedKeyStatusMessage([regularNode, otherNode], 'rpc', 'owner')).toBe(
      'Masternode key imported (2 nodes matched)',
    )
    expect(importedKeyStatusMessage([], 'rpc', 'voting')).toBe(
      'Masternode key imported (0 nodes matched)',
    )
    expect(importedKeyStatusMessage([], 'rpc', 'operator')).toBe(
      'Masternode key imported (0 nodes matched)',
    )
    expect(importedKeyStatusMessage([regularNode], 'rpc', 'voting')).toBe(
      'Masternode key imported (1 node matched)',
    )
    expect(importedKeyStatusMessage([regularNode, otherNode], 'rpc', 'operator')).toBe(
      'Masternode key imported (2 nodes matched)',
    )
  })

  it('reports matched node counts in P2P mode for all roles including zero matches', () => {
    const roles: MasternodeKeyRole[] = ['owner', 'voting', 'operator']
    for (const role of roles) {
      expect(importedKeyStatusMessage([], 'p2p', role)).toBe(
        'Masternode key imported (0 nodes matched)',
      )
      expect(importedKeyStatusMessage([regularNode], 'p2p', role)).toBe(
        'Masternode key imported (1 node matched)',
      )
      expect(importedKeyStatusMessage([regularNode, otherNode], 'p2p', role)).toBe(
        'Masternode key imported (2 nodes matched)',
      )
    }
  })

  it('falls back to the generic import notice when matched nodes are null', () => {
    const modes: ConnectionType[] = ['p2p', 'rpc']
    const roles: MasternodeKeyRole[] = ['owner', 'voting', 'operator']
    for (const mode of modes) {
      for (const role of roles) {
        expect(importedKeyStatusMessage(null, mode, role)).toBe(MANAGE_KEYS_COPY.keyImportedNotice)
      }
    }
  })
})

describe('Masternode action guards', () => {
  it('allows registrar updates and operator actions on solo nodes with derived key index 0', () => {
    const soloDerived = makeNode({
      isShared: false,
      shares: [],
      ownerKeyIndex: 0,
      operatorKeyIndex: 0,
    })

    expect(canUpdateNodeRegistrar(soloDerived)).toBe(true)
    expect(updateRegistrarDisabledReason(soloDerived)).toBeUndefined()
    expect(canUpdateNodeService(soloDerived)).toBe(true)
    expect(updateServiceDisabledReason(soloDerived)).toBeUndefined()
    expect(canRevokeNode(soloDerived)).toBe(true)
    expect(revokeNodeDisabledReason(soloDerived)).toBeUndefined()
  })

  it('allows Update Service on shared nodes with operatorKeyIndex while blocking Registrar updates and Revoke', () => {
    const sharedWithKeys = makeNode({
      isShared: true,
      shares: [makeShare({ ownerAddress: 'Xshare1', keyIndex: 0 })],
      ownerKeyIndex: 0,
      operatorKeyIndex: 0,
    })
    const sharedViaSharesOnly = makeNode({
      isShared: false,
      shares: [makeShare({ ownerAddress: 'Xshare2', keyIndex: 0 })],
      ownerKeyIndex: 0,
      operatorKeyIndex: 0,
    })
    const sharedRpcWithoutKeys = makeNode({
      isShared: true,
      shares: null,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
    })

    for (const node of [sharedWithKeys, sharedViaSharesOnly]) {
      expect(canUpdateNodeRegistrar(node)).toBe(false)
      expect(updateRegistrarDisabledReason(node)).toBe(NODE_DETAIL_COPY.sharedUpdateRegistrarUnsupported)
      expect(canUpdateNodeService(node)).toBe(true)
      expect(updateServiceDisabledReason(node)).toBeUndefined()
      expect(canRevokeNode(node)).toBe(false)
      expect(revokeNodeDisabledReason(node)).toBe(NODE_DETAIL_COPY.sharedRevokeUnsupported)
    }

    expect(canUpdateNodeRegistrar(sharedRpcWithoutKeys)).toBe(false)
    expect(updateRegistrarDisabledReason(sharedRpcWithoutKeys)).toBe(NODE_DETAIL_COPY.sharedUpdateRegistrarUnsupported)
    expect(canUpdateNodeService(sharedRpcWithoutKeys)).toBe(false)
    expect(updateServiceDisabledReason(sharedRpcWithoutKeys)).toBe(NODE_DETAIL_COPY.operatorKeyRequired)
    expect(canRevokeNode(sharedRpcWithoutKeys)).toBe(false)
    expect(revokeNodeDisabledReason(sharedRpcWithoutKeys)).toBe(NODE_DETAIL_COPY.sharedRevokeUnsupported)
  })

  it('blocks registrar updates and operator actions on solo nodes missing derived keys, including imported-only roles', () => {
    const soloNoKeys = makeNode({
      isShared: false,
      shares: null,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: [],
    })
    const soloImportedOnly = makeNode({
      isShared: false,
      shares: [],
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner', 'operator'],
    })

    for (const node of [soloNoKeys, soloImportedOnly]) {
      expect(canUpdateNodeRegistrar(node)).toBe(false)
      expect(updateRegistrarDisabledReason(node)).toBe(NODE_DETAIL_COPY.ownerKeyRequired)
      expect(canUpdateNodeService(node)).toBe(false)
      expect(updateServiceDisabledReason(node)).toBe(NODE_DETAIL_COPY.operatorKeyRequired)
      expect(canRevokeNode(node)).toBe(false)
      expect(revokeNodeDisabledReason(node)).toBe(NODE_DETAIL_COPY.operatorKeyRequired)
    }

    const ownerOnly = makeNode({
      isShared: false,
      ownerKeyIndex: 0,
      operatorKeyIndex: null,
    })
    expect(canUpdateNodeRegistrar(ownerOnly)).toBe(true)
    expect(updateRegistrarDisabledReason(ownerOnly)).toBeUndefined()
    expect(canUpdateNodeService(ownerOnly)).toBe(false)
    expect(updateServiceDisabledReason(ownerOnly)).toBe(NODE_DETAIL_COPY.operatorKeyRequired)
    expect(canRevokeNode(ownerOnly)).toBe(false)
    expect(revokeNodeDisabledReason(ownerOnly)).toBe(NODE_DETAIL_COPY.operatorKeyRequired)

    const operatorOnly = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: 0,
    })
    expect(canUpdateNodeRegistrar(operatorOnly)).toBe(false)
    expect(updateRegistrarDisabledReason(operatorOnly)).toBe(NODE_DETAIL_COPY.ownerKeyRequired)
    expect(canUpdateNodeService(operatorOnly)).toBe(true)
    expect(updateServiceDisabledReason(operatorOnly)).toBeUndefined()
    expect(canRevokeNode(operatorOnly)).toBe(true)
    expect(revokeNodeDisabledReason(operatorOnly)).toBeUndefined()

    const importedOperatorSignable = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['operator'],
      importedSigningRoles: ['operator'],
    })
    expect(canUpdateNodeService(importedOperatorSignable)).toBe(true)
    expect(updateServiceDisabledReason(importedOperatorSignable)).toBeUndefined()
    expect(canRevokeNode(importedOperatorSignable)).toBe(false)

    const soloImportedOperatorSignable = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['operator'],
      importedSigningRoles: ['operator'],
    })
    expect(canUpdateNodeService(soloImportedOperatorSignable)).toBe(true)
    expect(canRevokeNode(soloImportedOperatorSignable)).toBe(true)

    const soloImportedOwnerSignable = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      importedRoles: ['owner'],
      importedSigningRoles: ['owner'],
    })
    expect(canUpdateNodeRegistrar(soloImportedOwnerSignable)).toBe(true)
    expect(updateRegistrarDisabledReason(soloImportedOwnerSignable)).toBeUndefined()

    const registeringNode = makeNode({
      isShared: false,
      status: REGISTERING_MASTERNODE_STATUS,
      ownerKeyIndex: 0,
      ownerAddress: 'XownerReg',
      importedRoles: ['owner'],
      importedSigningRoles: ['owner'],
    })
    expect(canUpdateNodeRegistrar(registeringNode, new Set(['XownerReg']))).toBe(false)
    expect(updateRegistrarDisabledReason(registeringNode, new Set(['XownerReg']))).toBe(
      NODE_DETAIL_COPY.pendingRegistrationSecondary,
    )
  })
})

describe('Masternode action builders', () => {
  const txid = 'a'.repeat(64)

  it('includes confirming and confirmed unspent coins matching exact collateral duffs and sorts confirmed first', () => {
    const coins = [
      { txid, vout: 2, address: 'X3', satoshis: 100_000_000_000n, height: 0, timestamp: null, confirmations: 0, isLocked: false, collateral: false },
      { txid, vout: 1, address: 'X2', satoshis: 100_000_000_000n, height: 100, timestamp: null, confirmations: 6, isLocked: false, collateral: true },
      { txid, vout: 0, address: 'X1', satoshis: 100_000_000_000n, height: 100, timestamp: null, confirmations: 6, isLocked: false, collateral: false },
      { txid, vout: 3, address: 'X4', satoshis: 400_000_000_000n, height: 100, timestamp: null, confirmations: 6, isLocked: false, collateral: false },
    ]
    const regular = eligibleCollateralUtxos(coins, 'Regular')
    expect(regular.map(coin => coin.vout)).toEqual([0, 2])
    expect(isConfirmingUtxo(regular[0]!)).toBe(false)
    expect(isConfirmingUtxo(regular[1]!)).toBe(true)
    expect(isConfirmingUtxo({ height: 150, confirmations: 0 })).toBe(true)
    expect(isConfirmingUtxo({ height: 0, confirmations: 1 })).toBe(true)
    expect(isConfirmingUtxo({ height: 150, confirmations: 1 })).toBe(false)
    expect(isConfirmingUtxo({ height: 150 })).toBe(false)
    expect(eligibleCollateralUtxos(coins, 'Evo').map(coin => coin.vout)).toEqual([3])
  })

  it('parses operator reward percentage into basis points and validates routable service endpoints', () => {
    expect(parseOperatorRewardBps('0')).toBe(0)
    expect(parseOperatorRewardBps('5.25')).toBe(525)
    expect(parseOperatorRewardBps('100')).toBe(10000)
    expect(parseOperatorRewardBps('100.01')).toBeNull()
    expect(isRoutableIpv4('45.67.89.10')).toBe(true)
    expect(isRoutableIpv4('127.0.0.1')).toBe(false)
    expect(isRoutableIpv4('192.168.1.5')).toBe(false)
    expect(isRoutableIpv4('203.0.113.10')).toBe(false)
    expect(splitIpPortInput('45.67.89.10:19999')).toEqual({ ip: '45.67.89.10', port: '19999' })
    expect(splitIpPortInput('45.67.89.10')).toEqual({ ip: '45.67.89.10', port: null })
    expect(validateServiceEndpoint('45.67.89.10:9999', 'mainnet').error).toBeNull()
    expect(validateServiceEndpoint('45.67.89.10:19999', 'mainnet').error).toContain('9999')
    expect(validateServiceEndpoint('45.67.89.10:9999', 'testnet').error).toContain('9999')
    expect(validateServiceEndpoint('127.0.0.1:9999', 'mainnet').error).toContain('routable')
    expect(validateServiceEndpoint('203.0.113.10:9999', 'mainnet').error).toContain('routable')
    expect(isValidServiceIp('45.67.89.10')).toBe(true)
    expect(isValidServiceIp('127.0.0.1')).toBe(false)
    expect(isValidServiceIp('not-an-ip')).toBe(false)
    expect(isValidServicePort('9999', 'mainnet')).toBe(true)
    expect(isValidServicePort('19999', 'mainnet')).toBe(false)
    expect(isValidServicePort('9999', 'testnet')).toBe(false)
    expect(isValidServicePort('19999', 'testnet')).toBe(true)
    expect(isPlatformPortInvalid('26656', 26656, '443', '9999', 'mainnet')).toBe(false)
    expect(isPlatformPortInvalid('36656', 26656, '443', '9999', 'mainnet')).toBe(true)
    expect(isPlatformPortInvalid('1443', 36656, '1443', '19999', 'testnet')).toBe(true)
    expect(isPlatformPortInvalid('19999', 36656, '1443', '19999', 'testnet')).toBe(true)
    expect(isPlatformPortInvalid('36656', 36656, '1443', '19999', 'testnet')).toBe(false)
  })

  it('builds Regular and Evo masternode registrations and registrar/service updates', () => {
    const reg = buildMasternodeRegistration({
      type: 'Regular',
      collateralOutpoint: `${txid}:0`,
      payoutAddress: 'Xpayee',
      serviceAddress: '',
      operatorRewardPercent: '2.5',
      platformNodeId: '',
      platformP2PPort: '26656',
      platformHttpPort: '443',
      network: 'mainnet',
    })
    expect(reg.error).toBeNull()
    expect(reg.dto).toEqual({
      type: 'Regular',
      collateral: { txid, vout: 0 },
      serviceAddress: null,
      payoutAddress: 'Xpayee',
      operatorReward: 250,
      ownerAddress: null,
      votingAddress: null,
      operatorPublicKey: null,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })

    const updReg = buildRegistrarUpdate({
      payoutChoice: PayoutChoiceKind.Keep,
      payoutAddress: '',
      currentPayeeAddress: 'Xpayee',
      operatorChoice: RegistrarKeyChoiceKind.Wallet,
      operatorPublicKey: '',
      votingChoice: RegistrarKeyChoiceKind.Keep,
      votingAddress: '',
    })
    expect(updReg.error).toBeNull()
    expect(updReg.dto?.operator).toEqual({ kind: 'wallet' })

    const updSrv = buildServiceUpdate({
      type: 'Evo',
      serviceAddress: '45.67.89.10:19999',
      operatorPayoutAddress: '',
      platformNodeId: 'b'.repeat(40),
      platformP2PPort: '26656',
      platformHttpPort: '1443',
      network: 'testnet',
    })
    expect(updSrv.error).toBeNull()
    expect(updSrv.dto?.platformP2PPort).toBe(26656)

    const invalidOpPayout = buildServiceUpdate({
      type: 'Regular',
      serviceAddress: '45.67.89.10:19999',
      operatorPayoutAddress: 'not-a-valid-dash-address',
      platformNodeId: '',
      platformP2PPort: '',
      platformHttpPort: '',
      network: 'testnet',
    })
    expect(invalidOpPayout.dto).toBeNull()
    expect(invalidOpPayout.error).toContain('operator payout address')

    const regEmptyNodeId = buildMasternodeRegistration({
      type: 'Evo',
      collateralOutpoint: `${txid}:0`,
      payoutAddress: 'Xpayee',
      serviceAddress: '',
      operatorRewardPercent: '0',
      platformNodeId: '',
      platformP2PPort: '36656',
      platformHttpPort: '1443',
      network: 'testnet',
    })
    expect(regEmptyNodeId.error).toBeNull()
    expect(regEmptyNodeId.dto?.platformNodeId).toBeNull()

    const regInvalidNodeId = buildMasternodeRegistration({
      type: 'Evo',
      collateralOutpoint: `${txid}:0`,
      payoutAddress: 'Xpayee',
      serviceAddress: '',
      operatorRewardPercent: '0',
      platformNodeId: '1234',
      platformP2PPort: '36656',
      platformHttpPort: '1443',
      network: 'testnet',
    })
    expect(regInvalidNodeId.dto).toBeNull()
    expect(regInvalidNodeId.error).toContain('Platform Node ID')

    const updSrvEmptyNodeId = buildServiceUpdate({
      type: 'Evo',
      serviceAddress: '45.67.89.10:19999',
      operatorPayoutAddress: '',
      platformNodeId: '',
      platformP2PPort: '26656',
      platformHttpPort: '1443',
      network: 'testnet',
    })
    expect(updSrvEmptyNodeId.dto).toBeNull()
    expect(updSrvEmptyNodeId.error).toContain('Platform Node ID')
  })

  it('validates multi-step registration wizard fields, DIP-3 key collisions, and pending list status', () => {
    const payoutAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 1), 'testnet', true).getAddress()
    const ownerAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 2), 'testnet', true).getAddress()
    const collateralCoin = {
      txid,
      vout: 0,
      address: payoutAddr,
      satoshis: 400_000_000_000n,
      height: 0,
      timestamp: null,
      confirmations: 0,
      isLocked: false,
      collateral: false,
    }
    const baseDraft: RegisterWizardDraft = {
      type: 'Evo',
      collateralSource: 'wallet',
      selectedCollateral: `${txid}:0`,
      manualTxid: '',
      manualVout: '0',
      feeSourceMode: 'auto',
      feeSourceAddress: '',
      payoutMode: 'external',
      payoutAddress: payoutAddr,
      ownerMode: 'wallet',
      ownerAddress: '',
      votingMode: 'wallet',
      votingAddress: '',
      operatorMode: 'wallet',
      operatorPublicKey: '',
      operatorRewardPercent: '5',
      operatorPayoutAddress: '',
      serviceMode: 'now',
      serviceIp: '45.67.89.10',
      servicePort: '19999',
      platformNodeId: 'c'.repeat(40),
      platformP2PPort: '36656',
      platformHttpPort: '1443',
    }

    const ok = validateRegistrationWizard(baseDraft, [collateralCoin], [collateralCoin], 'testnet')
    expect(ok.step1Error).toBeNull()
    expect(ok.step2Error).toBeNull()
    expect(ok.step3Error).toBeNull()
    expect(ok.dto?.type).toBe('Evo')
    expect(ok.dto?.serviceAddress).toBe('45.67.89.10:19999')
    expect(ok.dto?.ownerAddress).toBeNull()
    expect(ok.dto?.votingAddress).toBeNull()
    expect(ok.dto?.operatorPublicKey).toBeNull()

    const okWithCustomFeePending = validateRegistrationWizard(
      { ...baseDraft, feeSourceMode: 'address', feeSourceAddress: '' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(okWithCustomFeePending.step1Error).toBeNull()

    const walletPayoutOk = validateRegistrationWizard(
      { ...baseDraft, payoutMode: 'wallet', payoutAddress: '' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
      payoutAddr,
    )
    expect(walletPayoutOk.step2Error).toBeNull()
    expect(walletPayoutOk.dto?.payoutAddress).toBe(payoutAddr)

    const walletPayoutMissing = validateRegistrationWizard(
      { ...baseDraft, payoutMode: 'wallet', payoutAddress: '' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
      null,
    )
    expect(walletPayoutMissing.step2Error).toContain('Payout address')

    const sameOwner = validateRegistrationWizard(
      { ...baseDraft, ownerMode: 'external', ownerAddress: payoutAddr },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(sameOwner.step2Error).toContain('owner')

    const customOwnerDiff = validateRegistrationWizard(
      {
        ...baseDraft,
        ownerMode: 'external',
        ownerAddress: ownerAddr,
        votingMode: 'external',
        votingAddress: ownerAddr,
        operatorMode: 'external',
        operatorPublicKey: 'ab'.repeat(48),
      },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(customOwnerDiff.step2Error).toBeNull()
    expect(customOwnerDiff.dto?.ownerAddress).toBe(ownerAddr)
    expect(customOwnerDiff.dto?.votingAddress).toBe(ownerAddr)
    expect(customOwnerDiff.dto?.operatorPublicKey).toBe('ab'.repeat(48))

    expect(resolveCollateralSource('auto')).toBe('auto')
    expect(resolveCollateralSource('wallet')).toBe('auto')
    expect(resolveCollateralSource('prepare')).toBe('prepare')
    expect(resolveCollateralSource('manual')).toBe('manual')

    const autoNoCollateral = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'auto' },
      [],
      [],
      'testnet',
    )
    expect(autoNoCollateral.step1Error).toBe('Create an internal collateral transfer or enter a manual outpoint')
    expect(autoNoCollateral.autoNeedsCollateralCreation).toBe(false)
    expect(autoNoCollateral.autoCollateralShortfallDuffs).toBe(400_000_000_000n)

    const nonExactSufficientCoin: SelectableUtxo = {
      ...collateralCoin,
      txid: 'e'.repeat(64),
      satoshis: 420_000_000_000n,
    }
    const autoNeedsCreation = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'auto', selectedCollateral: '' },
      [],
      [nonExactSufficientCoin],
      'testnet',
    )
    expect(autoNeedsCreation.step1Error).toBeNull()
    expect(autoNeedsCreation.autoNeedsCollateralCreation).toBe(true)
    expect(autoNeedsCreation.autoCollateralShortfallDuffs).toBe(0n)
    expect(autoNeedsCreation.selectedCoin).toBeNull()
    expect(autoNeedsCreation.dto).toBeNull()

    const autoWithCollateral = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'auto', selectedCollateral: '' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(autoWithCollateral.step1Error).toBeNull()
    expect(autoWithCollateral.autoNeedsCollateralCreation).toBe(false)
    expect(autoWithCollateral.selectedCoin).toEqual(collateralCoin)

    const prepareCombineMode = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'prepare', selectedCollateral: COMBINE_COLLATERAL_SELECTION },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(prepareCombineMode.step1Error).toBe(
      'Select an exact collateral UTXO, create an internal collateral transfer, or enter a manual outpoint',
    )
    expect(prepareCombineMode.selectedCoin).toBeNull()
    expect(prepareCombineMode.dto).toBeNull()

    const prepareWithExact = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'prepare', selectedCollateral: `${txid}:0` },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(prepareWithExact.step1Error).toBeNull()
    expect(prepareWithExact.selectedCoin).toEqual(collateralCoin)

    const manualMissing = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'manual', manualTxid: 'b'.repeat(64), manualVout: '1' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(manualMissing.step1Error).toBeNull()
    expect(manualMissing.manualOutpointMissingFromWallet).toBe(true)
    expect(manualMissing.dto?.collateral).toEqual({ txid: 'b'.repeat(64), vout: 1 })

    const manualUpperMatch = validateRegistrationWizard(
      { ...baseDraft, collateralSource: 'manual', manualTxid: txid.toUpperCase(), manualVout: '0' },
      [collateralCoin],
      [collateralCoin],
      'testnet',
    )
    expect(manualUpperMatch.step1Error).toBeNull()
    expect(manualUpperMatch.manualOutpointMissingFromWallet).toBe(false)
    expect(manualUpperMatch.selectedCoin).toEqual(collateralCoin)
    expect(manualUpperMatch.dto?.collateral).toEqual({ txid, vout: 0 })

    const pendingNode = makeNode({
      proTxHash: '00'.repeat(32),
      status: REGISTERING_MASTERNODE_STATUS,
      votingKeyIndex: null,
    })
    expect(masternodeStatus(REGISTERING_MASTERNODE_STATUS)).toEqual({ tone: StatusPillTone.Warning, label: 'Registering' })
    expect(nodeAccessDisplay(pendingNode)).toEqual({
      primary: NODE_DETAIL_COPY.pendingRegistrationPrimary,
      secondary: NODE_DETAIL_COPY.pendingRegistrationSecondary,
    })
    expect(filterNodes([regularNode, pendingNode], '', NodeSegment.All).map(n => n.proTxHash)).toEqual([
      pendingNode.proTxHash,
      regularNode.proTxHash,
    ])
    expect(filterNodes([regularNode, pendingNode], '', NodeSegment.Banned)).toEqual([])
    expect(classifyVotingMasternodes([pendingNode]).ineligible[0]?.reason).toBe('Awaiting block confirmation')
  })

  it('matches imported owner, voting, operator (basic or legacy), and shared share keys for a node', () => {
    const basicOp = 'b1861e7cebdb77ae860788edf2d8b80fda62bcd4647a4cee6841b753b7c438b4c084554b2d71703891092b6d9e509f05'
    const soloNode = makeNode({
      ownerAddress: 'XownerMatch',
      votingAddress: 'XvotingMatch',
      operatorPublicKey: basicOp.toUpperCase(),
    })
    const sharedNode = makeNode({
      isShared: true,
      ownerAddress: null,
      votingAddress: 'XvotingOther',
      operatorPublicKey: '00'.repeat(48),
      shares: [
        makeShare({ ownerAddress: 'XshareA' }),
        makeShare({ ownerAddress: 'XshareB' }),
      ],
    })
    const imported = [
      { role: 'owner' as const, publicKey: 'XownerMatch', hasPrivateKey: true },
      { role: 'voting' as const, publicKey: 'XvotingMatch', hasPrivateKey: true },
      { role: 'operator' as const, publicKey: basicOp, hasPrivateKey: true },
      { role: 'owner' as const, publicKey: 'XshareB', hasPrivateKey: true },
      { role: 'voting' as const, publicKey: 'Xunrelated', hasPrivateKey: true },
    ]

    expect(nodeImportedKeys(soloNode, imported).map(k => k.role)).toEqual(['owner', 'voting', 'operator'])
    expect(nodeImportedKeys(sharedNode, imported)).toEqual([
      { role: 'owner', publicKey: 'XshareB', hasPrivateKey: true },
    ])
  })
})

describe('Masternode view mode and card display helpers', () => {
  it('parses persisted view mode and defaults invalid values to cards', () => {
    expect(parseMasternodeViewMode(MasternodeViewMode.List)).toBe(MasternodeViewMode.List)
    expect(parseMasternodeViewMode(MasternodeViewMode.Cards)).toBe(MasternodeViewMode.Cards)
    expect(parseMasternodeViewMode(null)).toBe(MasternodeViewMode.Cards)
    expect(parseMasternodeViewMode(undefined)).toBe(MasternodeViewMode.Cards)
    expect(parseMasternodeViewMode('')).toBe(MasternodeViewMode.Cards)
    expect(parseMasternodeViewMode('table')).toBe(MasternodeViewMode.Cards)
  })

  it('resolves nodeCustomLabel with priority order and ignores whitespace or non-owned shared addresses', () => {
    const solo = makeNode({
      collateralAddress: 'Xcol',
      payeeAddress: 'Xpay',
    })
    expect(nodeCustomLabel(solo)).toBeNull()
    expect(nodeCustomLabel(solo, new Map())).toBeNull()
    expect(nodeCustomLabel(solo, new Map([['Xcol', '   '], ['Xpay', '  Payout Label  ']]))).toBe('Payout Label')
    expect(nodeCustomLabel(solo, new Map([['Xcol', 'Collateral Label'], ['Xpay', 'Payout Label']]))).toBe('Collateral Label')

    const shared = makeNode({
      isShared: true,
      collateralAddress: 'XsharedCol',
      payeeAddress: 'XsharedPayeeIgnored',
      shares: [
        makeShare({ ownerAddress: 'XextShare', keyIndex: null, imported: false }),
        makeShare({ ownerAddress: 'XownedShare1', keyIndex: 0 }),
        makeShare({ ownerAddress: 'XownedShare2', imported: true }),
      ],
    })
    expect(nodeCustomLabel(shared, new Map([['XsharedPayeeIgnored', 'Pool'], ['XextShare', 'Other']]))).toBeNull()
    expect(nodeCustomLabel(shared, new Map([['XownedShare1', '   '], ['XownedShare2', ' My Share ']]))).toBe('My Share')
    expect(nodeCustomLabel(shared, new Map([['XsharedCol', 'Shared Collateral'], ['XownedShare1', 'Share 1']]))).toBe('Shared Collateral')
  })

  it('formats nodeCardTitle, collateral, governance weight, and last-paid display', () => {
    const regular = makeNode({ type: 'Regular', collateralAddress: 'Xcol', lastPaidBlock: 0 })
    const evo = makeNode({ type: 'Evo', collateralAddress: 'XevoCol', lastPaidBlock: 123456 })
    const nullPaid = makeNode({ lastPaidBlock: null })
    const registering = makeNode({ status: REGISTERING_MASTERNODE_STATUS, lastPaidBlock: 100 })

    expect(nodeCardTitle(regular)).toBe(NODE_CARD_COPY.regularTitle)
    expect(nodeCardTitle(evo)).toBe(NODE_CARD_COPY.evoTitle)
    expect(nodeCardTitle(evo, new Map([['XevoCol', 'Validator One']]))).toBe('Validator One')

    expect(nodeCollateralDisplay('Regular')).toBe(NODE_CARD_COPY.regularCollateral)
    expect(nodeCollateralDisplay('Evo')).toBe(NODE_CARD_COPY.evoCollateral)
    expect(nodeVotingWeightDisplay('Regular')).toBe(NODE_CARD_COPY.regularVotingWeight)
    expect(nodeVotingWeightDisplay('Evo')).toBe(NODE_CARD_COPY.evoVotingWeight)

    expect(nodeLastPaidDisplay(regular)).toBe(NODE_CARD_COPY.neverPaid)
    expect(nodeLastPaidDisplay(makeNode({ lastPaidBlock: -1 }))).toBe(NODE_CARD_COPY.neverPaid)
    expect(nodeLastPaidDisplay(evo)).toBe('#123,456')
    expect(nodeLastPaidDisplay(nullPaid)).toBe(NODE_DETAIL_COPY.unavailable)
    expect(nodeLastPaidDisplay(registering)).toBe(NODE_CARD_COPY.awaitingConfirmation)
  })

  it('formats nodeLastPaidAgo from Unix seconds and returns null when unpaid or registering', () => {
    const now = 1_750_000_000_000
    const nowSeconds = Math.floor(now / 1000)

    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: nowSeconds - 20 }), now)).toBe('just now')
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: nowSeconds - 7200 }), now)).toBe('2h ago')
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: nowSeconds - 3 * 86_400 }), now)).toBe('3d ago')
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 0, lastPaidTime: nowSeconds - 7200 }), now)).toBeNull()
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: 0 }), now)).toBeNull()
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: null }), now)).toBeNull()
    expect(nodeLastPaidAgo(makeNode({ lastPaidBlock: 123456, lastPaidTime: Number.NaN }), now)).toBeNull()
    expect(nodeLastPaidAgo(makeNode({ status: REGISTERING_MASTERNODE_STATUS, lastPaidBlock: 123456, lastPaidTime: nowSeconds - 60 }), now)).toBeNull()
  })

  it('builds nodeRolePills for solo nodes across wallet, imported, watch-only, and external origins', () => {
    const soloWalletImportedWatch = makeNode({
      isShared: false,
      ownerKeyIndex: 0,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: ['operator', 'voting'],
      importedSigningRoles: ['operator'],
    })
    expect(nodeRolePills(soloWalletImportedWatch)).toEqual([
      {
        role: 'owner',
        label: 'Owner',
        origin: 'wallet',
        originLabel: NODE_CARD_COPY.walletOriginShort,
        inWallet: true,
        canSign: true,
      },
      {
        role: 'operator',
        label: 'Operator',
        origin: 'imported',
        originLabel: NODE_CARD_COPY.importedOriginShort,
        inWallet: true,
        canSign: true,
      },
      {
        role: 'voting',
        label: 'Voting',
        origin: 'watch-only',
        originLabel: NODE_CARD_COPY.watchOnlyOriginShort,
        inWallet: true,
        canSign: false,
      },
    ])

    const soloExternal = makeNode({
      isShared: false,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: [],
      importedSigningRoles: [],
    })
    expect(nodeRolePills(soloExternal)).toEqual([
      { role: 'owner', label: 'Owner', origin: 'external', originLabel: NODE_CARD_COPY.externalOriginShort, inWallet: false, canSign: false },
      { role: 'operator', label: 'Operator', origin: 'external', originLabel: NODE_CARD_COPY.externalOriginShort, inWallet: false, canSign: false },
      { role: 'voting', label: 'Voting', origin: 'external', originLabel: NODE_CARD_COPY.externalOriginShort, inWallet: false, canSign: false },
    ])
  })

  it('builds nodeRolePills for shared nodes using owned shares for the owner role', () => {
    const sharedWalletShare = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: 0,
      importedRoles: [],
      importedSigningRoles: [],
      shares: [
        makeShare({ ownerAddress: 'Xwatch', imported: true, canSign: false }),
        makeShare({ ownerAddress: 'Xwallet', keyIndex: 0 }),
      ],
    })
    expect(nodeRolePills(sharedWalletShare)).toEqual([
      { role: 'owner', label: 'Owner', origin: 'wallet', originLabel: NODE_CARD_COPY.walletOriginShort, inWallet: true, canSign: true },
      { role: 'operator', label: 'Operator', origin: 'external', originLabel: NODE_CARD_COPY.externalOriginShort, inWallet: false, canSign: false },
      { role: 'voting', label: 'Voting', origin: 'wallet', originLabel: NODE_CARD_COPY.walletOriginShort, inWallet: true, canSign: true },
    ])

    const sharedImportedSignableShare = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: ['operator'],
      importedSigningRoles: ['operator'],
      shares: [
        makeShare({ ownerAddress: 'Xwatch', imported: true, canSign: false }),
        makeShare({ ownerAddress: 'XimpSign', imported: true, canSign: true }),
      ],
    })
    expect(nodeRolePills(sharedImportedSignableShare)[0]).toEqual({
      role: 'owner',
      label: 'Owner',
      origin: 'imported',
      originLabel: NODE_CARD_COPY.importedOriginShort,
      inWallet: true,
      canSign: true,
    })
    expect(nodeRolePills(sharedImportedSignableShare)[1]?.origin).toBe('imported')

    const sharedWatchOnlyShare = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      shares: [
        makeShare({ ownerAddress: 'Xwatch', imported: true, canSign: false }),
      ],
    })
    expect(nodeRolePills(sharedWatchOnlyShare)[0]).toEqual({
      role: 'owner',
      label: 'Owner',
      origin: 'watch-only',
      originLabel: NODE_CARD_COPY.watchOnlyOriginShort,
      inWallet: true,
      canSign: false,
    })

    const sharedExternalShares = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      shares: [
        makeShare({ ownerAddress: 'Xext', keyIndex: null, imported: false, canSign: false }),
      ],
    })
    expect(nodeRolePills(sharedExternalShares)[0]).toEqual({
      role: 'owner',
      label: 'Owner',
      origin: 'external',
      originLabel: NODE_CARD_COPY.externalOriginShort,
      inWallet: false,
      canSign: false,
    })

    const sharedNullShares = makeNode({
      isShared: true,
      ownerKeyIndex: null,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      shares: null,
    })
    expect(nodeRolePills(sharedNullShares)[0]).toEqual({
      role: 'owner',
      label: 'Owner',
      origin: 'external',
      originLabel: NODE_CARD_COPY.externalOriginShort,
      inWallet: false,
      canSign: false,
    })
  })
})

describe('Unmatched imported keys helpers', () => {
  it('builds stable importedKeyRowId values from role and publicKey', () => {
    expect(importedKeyRowId({ role: 'owner', publicKey: 'XownerKey' })).toBe('owner:XownerKey')
    expect(importedKeyRowId({ role: 'voting', publicKey: 'XvotingKey' })).toBe('voting:XvotingKey')
    expect(importedKeyRowId({ role: 'operator', publicKey: 'ab'.repeat(48) })).toBe(`operator:${'ab'.repeat(48)}`)
  })

  it('formats unmatchedImportedKeysTitle for single and plural counts', () => {
    expect(unmatchedImportedKeysTitle(1)).toBe(UNMATCHED_IMPORTED_KEYS_COPY.bannerSingle)
    expect(unmatchedImportedKeysTitle(0)).toBe('0 unmatched imported keys')
    expect(unmatchedImportedKeysTitle(3)).toBe('3 unmatched imported keys')
  })

  it('formats removeImportedKeysConfirmLabel for removing, single, and plural counts', () => {
    expect(removeImportedKeysConfirmLabel(1, true)).toBe(REMOVE_IMPORTED_KEYS_COPY.removing)
    expect(removeImportedKeysConfirmLabel(3, true)).toBe(REMOVE_IMPORTED_KEYS_COPY.removing)
    expect(removeImportedKeysConfirmLabel(1, false)).toBe(REMOVE_IMPORTED_KEYS_COPY.confirmSingle)
    expect(removeImportedKeysConfirmLabel(0, false)).toBe('Remove 0 keys')
    expect(removeImportedKeysConfirmLabel(3, false)).toBe('Remove 3 keys')
  })

  it('detects unmatched owner keys only in rpc mode', () => {
    const ownerKey = { role: 'owner' as const, publicKey: 'Xowner', hasPrivateKey: false }
    const votingKey = { role: 'voting' as const, publicKey: 'Xvoting', hasPrivateKey: true }
    const operatorKey = { role: 'operator' as const, publicKey: 'ab'.repeat(48), hasPrivateKey: true }

    expect(hasUnmatchedRpcOwnerKey([], 'rpc')).toBe(false)
    expect(hasUnmatchedRpcOwnerKey([votingKey, operatorKey], 'rpc')).toBe(false)
    expect(hasUnmatchedRpcOwnerKey([votingKey, ownerKey], 'rpc')).toBe(true)
    expect(hasUnmatchedRpcOwnerKey([ownerKey], 'p2p')).toBe(false)
    expect(hasUnmatchedRpcOwnerKey([], 'p2p')).toBe(false)
  })
})

describe('Pre-sync stored masternode display helpers', () => {
  it('excludes Unknown pre-sync rows from Banned and uses neutral title and unavailable collateral/voting stats', () => {
    const storedNode: MasternodeDto = {
      ...regularNode,
      proTxHash: 'ab'.repeat(32),
      type: UNKNOWN_MASTERNODE_TYPE,
      status: UNKNOWN_MASTERNODE_STATUS,
      posePenaltyScore: null,
      collateralAddress: null,
      serviceAddress: null,
      payeeAddress: null,
      ownerAddress: null,
      votingAddress: '',
      operatorPublicKey: '',
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      lastPaidBlock: null,
      lastPaidTime: null,
      isShared: null,
      shares: null,
    }

    expect(filterNodes([storedNode], '', NodeSegment.All).map(n => n.proTxHash)).toEqual([storedNode.proTxHash])
    expect(filterNodes([storedNode], '', NodeSegment.Banned)).toEqual([])
    expect(nodeCardTitle(storedNode)).toBe(NODE_DETAIL_COPY.typeTitle)
    expect(nodeCollateralDisplay(storedNode.type)).toBe(NODE_DETAIL_COPY.unavailable)
    expect(nodeVotingWeightDisplay(storedNode.type)).toBe(NODE_DETAIL_COPY.unavailable)
    expect(masternodeStatus(storedNode.status)).toEqual({ tone: StatusPillTone.Inactive, label: UNKNOWN_MASTERNODE_STATUS })
  })
})

describe('Shared ownership badge, role pill tones, type icon tones, and table columns', () => {
  it('formats sharedOwnershipBadgeText for null and populated share summaries', () => {
    expect(sharedOwnershipBadgeText(null)).toBe(NODE_DETAIL_COPY.sharedBadge)

    const quarter = calculateShareSummary([
      makeShare({ ownerAddress: 'Xowned', amountDuffs: dash(250), keyIndex: 0 }),
      makeShare({ ownerAddress: 'Xext', amountDuffs: dash(750) }),
    ])
    expect(sharedOwnershipBadgeText(quarter)).toBe('Shared · 25%')

    const zeroOwned = calculateShareSummary([
      makeShare({ ownerAddress: 'Xext1', amountDuffs: dash(500) }),
      makeShare({ ownerAddress: 'Xext2', amountDuffs: dash(500) }),
    ])
    expect(sharedOwnershipBadgeText(zeroOwned)).toBe('Shared · 0%')

    const fractionalEvo = calculateShareSummary([
      makeShare({ ownerAddress: 'Xowned', amountDuffs: dash(250), imported: true }),
      makeShare({ ownerAddress: 'Xext', amountDuffs: dash(3750) }),
    ])
    expect(sharedOwnershipBadgeText(fractionalEvo)).toBe('Shared · 6.25%')
  })

  it('returns shared role pill and dot tone classes for all origins', () => {
    expect(rolePillToneClass('wallet')).toBe(NODE_ROLE_PILL_TONE_CLASSES.wallet)
    expect(rolePillToneClass('imported')).toBe(NODE_ROLE_PILL_TONE_CLASSES.imported)
    expect(rolePillToneClass('watch-only')).toBe(NODE_ROLE_PILL_TONE_CLASSES['watch-only'])
    expect(rolePillToneClass('external')).toBe(NODE_ROLE_PILL_TONE_CLASSES.external)

    expect(roleDotToneClass('wallet')).toBe(NODE_ROLE_DOT_TONE_CLASSES.wallet)
    expect(roleDotToneClass('imported')).toBe(NODE_ROLE_DOT_TONE_CLASSES.imported)
    expect(roleDotToneClass('watch-only')).toBe(NODE_ROLE_DOT_TONE_CLASSES['watch-only'])
    expect(roleDotToneClass('external')).toBe(NODE_ROLE_DOT_TONE_CLASSES.external)
  })

  it('maps masternode types to distinct icon badge tone classes', () => {
    expect(masternodeTypeIconToneClass(EVO_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_ICON_TONES.evo)
    expect(masternodeTypeIconToneClass(REGULAR_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_ICON_TONES.regular)
    expect(masternodeTypeIconToneClass(UNKNOWN_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_ICON_TONES.unknown)
    expect(masternodeTypeIconToneClass('FutureType')).toBe(MASTERNODE_TYPE_ICON_TONES.unknown)
  })

  it('defines row icon sizing and maps masternode types to pill tone classes', () => {
    expect(MASTERNODE_TYPE_ICON_SIZES.row).toEqual({ containerClass: 'size-8 rounded-full', iconSize: 15 })
    expect(masternodeTypePillClass(EVO_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_PILL_CLASSES[EVO_MASTERNODE_TYPE])
    expect(masternodeTypePillClass(REGULAR_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_PILL_CLASSES.default)
    expect(masternodeTypePillClass(UNKNOWN_MASTERNODE_TYPE)).toBe(MASTERNODE_TYPE_PILL_CLASSES.default)
    expect(masternodeTypePillClass('FutureType')).toBe(MASTERNODE_TYPE_PILL_CLASSES.default)
  })
})

describe('List redesign helpers: service split, stake summary, status pills, and type filters', () => {
  it('splits IPv4, IPv6, bare hosts, and unassigned service addresses', () => {
    expect(splitServiceDisplay('147.124.203.54:19999')).toEqual({ host: '147.124.203.54', port: ':19999', assigned: true })
    expect(splitServiceDisplay('[2001:db8::1]:9999')).toEqual({ host: '[2001:db8::1]', port: ':9999', assigned: true })
    expect(splitServiceDisplay('147.124.203.54')).toEqual({ host: '147.124.203.54', port: null, assigned: true })
    expect(splitServiceDisplay('0.0.0.0:0')).toEqual({ host: 'Unassigned', port: null, assigned: false })
    expect(splitServiceDisplay(null)).toEqual({ host: 'Unassigned', port: null, assigned: false })
  })

  it('determines solo node ownership accurately', () => {
    const ownerDerived = makeNode({ ownerKeyIndex: 0, votingKeyIndex: null, operatorKeyIndex: null })
    const ownerImported = makeNode({ ownerKeyIndex: null, votingKeyIndex: null, operatorKeyIndex: null, importedRoles: ['owner'] })
    const ownerAddressWallet = makeNode({ ownerKeyIndex: null, votingKeyIndex: 0, ownerAddress: 'XwalletOwner' })
    const collateralAddressWallet = makeNode({ ownerKeyIndex: null, votingKeyIndex: 0, collateralAddress: 'XwalletCollat' })
    const collateralOutpointOnly = makeNode({ ownerKeyIndex: null, votingKeyIndex: null, operatorKeyIndex: null, importedRoles: [] })
    const votingOnly = makeNode({ ownerKeyIndex: null, votingKeyIndex: 0, operatorKeyIndex: null, importedRoles: [] })
    const operatorOnly = makeNode({ ownerKeyIndex: null, votingKeyIndex: null, operatorKeyIndex: 0, importedRoles: [] })
    const walletAddresses = new Set(['XwalletOwner', 'XwalletCollat'])

    expect(isOwnedSoloNode(ownerDerived, walletAddresses)).toBe(true)
    expect(isOwnedSoloNode(ownerImported, walletAddresses)).toBe(true)
    expect(isOwnedSoloNode(ownerAddressWallet, walletAddresses)).toBe(true)
    expect(isOwnedSoloNode(collateralAddressWallet, walletAddresses)).toBe(true)
    expect(isOwnedSoloNode(collateralOutpointOnly, walletAddresses)).toBe(true)
    expect(isOwnedSoloNode(votingOnly, walletAddresses)).toBe(false)
    expect(isOwnedSoloNode(operatorOnly, walletAddresses)).toBe(false)
  })

  it('calculates tab stake totals and formats Dash labels with thousands separators', () => {
    const ownedRegular = makeNode({ proTxHash: 'r1', type: 'Regular', ownerKeyIndex: 0 })
    const ownedEvo = makeNode({ proTxHash: 'e1', type: 'Evo', ownerKeyIndex: 1 })
    const votingOnly = makeNode({ proTxHash: 'v1', type: 'Evo', ownerKeyIndex: null, votingKeyIndex: 0 })
    const unknownOwned = makeNode({ proTxHash: 'u1', type: UNKNOWN_MASTERNODE_TYPE, ownerKeyIndex: 0 })

    expect(calculateTabStakeDuffs([ownedRegular, ownedEvo, votingOnly, unknownOwned], false)).toBe(dash(5000))

    const sharedA = makeNode({
      proTxHash: 's1',
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'X1', amountDuffs: dash(250), keyIndex: 0 }),
        makeShare({ ownerAddress: 'X2', amountDuffs: dash(750) }),
      ],
    })
    const sharedB = makeNode({
      proTxHash: 's2',
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'X3', amountDuffs: dash(2000), imported: true }),
        makeShare({ ownerAddress: 'X4', amountDuffs: dash(2000) }),
      ],
    })
    const sharedPending = makeNode({ proTxHash: 's3', isShared: true, shares: null })

    expect(calculateTabStakeDuffs([sharedA, sharedB, sharedPending], true)).toBe(dash(2250))

    expect(formatStakeDashLabel(0n)).toBe('0 Dash')
    expect(formatStakeDashLabel(dash(100))).toBe('100 Dash')
    expect(formatStakeDashLabel(dash(2250))).toBe('2,250 Dash')
    expect(formatStakeDashLabel(dash(1234) + 50_000_000n)).toBe('1,234.5 Dash')
  })

  it('builds nodeStakeDisplay for shared, owned solo, unknown solo, and non-owner watch-only nodes', () => {
    const sharedOwned = makeNode({
      isShared: true,
      shares: [
        makeShare({ ownerAddress: 'X1', amountDuffs: dash(250), keyIndex: 0 }),
        makeShare({ ownerAddress: 'X2', amountDuffs: dash(750) }),
      ],
    })
    expect(nodeStakeDisplay(sharedOwned)).toEqual({
      percentLabel: '25%',
      amountLabel: '250 Dash',
      ratio: 0.25,
      isStake: true,
    })

    const sharedUnindexed = makeNode({ isShared: true, shares: null })
    expect(nodeStakeDisplay(sharedUnindexed)).toEqual({
      percentLabel: '0%',
      amountLabel: NODE_DETAIL_COPY.pendingIndex,
      ratio: 0,
      isStake: true,
    })

    expect(nodeStakeDisplay(makeNode({ type: 'Regular', ownerKeyIndex: 0 }))).toEqual({
      percentLabel: '100%',
      amountLabel: '1,000 Dash',
      ratio: 1,
      isStake: false,
    })

    expect(nodeStakeDisplay(makeNode({ type: 'Evo', ownerKeyIndex: 0 }))).toEqual({
      percentLabel: '100%',
      amountLabel: '4,000 Dash',
      ratio: 1,
      isStake: false,
    })

    expect(nodeStakeDisplay(makeNode({ type: UNKNOWN_MASTERNODE_TYPE, ownerKeyIndex: 0 }))).toEqual({
      percentLabel: '100%',
      amountLabel: NODE_DETAIL_COPY.unavailable,
      ratio: 1,
      isStake: false,
    })

    expect(nodeStakeDisplay(makeNode({ ownerKeyIndex: null, votingKeyIndex: 0 }))).toEqual({
      percentLabel: '0%',
      amountLabel: 'Voting',
      ratio: 0,
      isStake: false,
    })
  })

  it('maps statuses to Figma pill classes and handles type filters', () => {
    expect(masternodeStatusPillClass('ENABLED')).toBe(MASTERNODE_STATUS_PILL_CLASSES.ENABLED)
    expect(masternodeStatusPillClass('POSE_BANNED')).toBe(MASTERNODE_STATUS_PILL_CLASSES.POSE_BANNED)
    expect(masternodeStatusPillClass(REGISTERING_MASTERNODE_STATUS)).toBe(MASTERNODE_STATUS_PILL_CLASSES.REGISTERING)
    expect(masternodeStatusPillClass('UNKNOWN')).toBe(MASTERNODE_STATUS_PILL_CLASSES.default)

    const regular = makeNode({ proTxHash: 'a', type: 'Regular', votingKeyIndex: 0 })
    const evo = makeNode({ proTxHash: 'b', type: 'Evo', votingKeyIndex: null, status: 'POSE_BANNED' })
    const list = [regular, evo]

    expect(filterNodes(list, '', NodeSegment.All, 'all')).toEqual([regular, evo])
    expect(filterNodes(list, '', NodeSegment.All, 'Regular')).toEqual([regular])
    expect(filterNodes(list, '', NodeSegment.All, 'Evo')).toEqual([evo])
    expect(filterNodes(list, '', NodeSegment.Active, 'all')).toEqual([regular])
    expect(nodeSegmentOptions(list, '', 'Evo')).toEqual([
      { value: NodeSegment.All, label: 'All · 1' },
      { value: NodeSegment.Active, label: 'Active · 0' },
      { value: NodeSegment.Banned, label: 'Banned · 1' },
    ])
    expect(nodeTypeFilterOptions(list, '', NodeSegment.All)).toEqual([
      { value: 'all', label: 'All types · 2' },
      { value: 'Regular', label: 'Masternode · 1' },
      { value: 'Evo', label: 'EvoNode · 1' },
    ])
    expect(nodeTypeFilterOptions(list, '', NodeSegment.Active)).toEqual([
      { value: 'all', label: 'All types · 1' },
      { value: 'Regular', label: 'Masternode · 1' },
      { value: 'Evo', label: 'EvoNode · 0' },
    ])
    expect(nodeTypeFilterOptions(list, '', NodeSegment.Banned)).toEqual([
      { value: 'all', label: 'All types · 1' },
      { value: 'Regular', label: 'Masternode · 0' },
      { value: 'Evo', label: 'EvoNode · 1' },
    ])
  })

  it('returns P2P syncing copy or shared empty copy for SharedTab empty state', () => {
    expect(emptySharedNodesDescription('p2p', false)).toBe(NODES_TAB_COPY.p2pSyncing)
    expect(emptySharedNodesDescription('p2p', true)).toBe(MASTERNODE_LIST_COPY.sharedEmptyDescription)
    expect(emptySharedNodesDescription('rpc', false)).toBe(MASTERNODE_LIST_COPY.sharedEmptyDescription)
    expect(emptySharedNodesDescription('rpc', true)).toBe(MASTERNODE_LIST_COPY.sharedEmptyDescription)
  })
})

describe('isBannedMasternode and resolveRegistrarUpdateDraft', () => {
  it('classifies active and banned masternode statuses across ENABLED, POSE_BANNED, REGISTERING, and Unknown', () => {
    expect(isActiveMasternode({ status: 'ENABLED' })).toBe(true)
    expect(isActiveMasternode({ status: 'POSE_BANNED' })).toBe(false)
    expect(isActiveMasternode({ status: REGISTERING_MASTERNODE_STATUS })).toBe(false)
    expect(isActiveMasternode({ status: UNKNOWN_MASTERNODE_STATUS })).toBe(false)
    expect(isBannedMasternode({ status: 'ENABLED' })).toBe(false)
    expect(isBannedMasternode({ status: 'POSE_BANNED' })).toBe(true)
    expect(isBannedMasternode({ status: REGISTERING_MASTERNODE_STATUS })).toBe(false)
    expect(isBannedMasternode({ status: UNKNOWN_MASTERNODE_STATUS })).toBe(false)
  })

  it('resolves keep detection, edited values, custom vs wallet key checkboxes, and DIP-3 validation', () => {
    const payee = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 10), 'testnet', true).getAddress()
    const newPayee = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 11), 'testnet', true).getAddress()
    const owner = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 12), 'testnet', true).getAddress()
    const collateral = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 13), 'testnet', true).getAddress()
    const voting = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 14), 'testnet', true).getAddress()
    const newVoting = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 15), 'testnet', true).getAddress()
    const currentOp = 'ab'.repeat(48)
    const newOp = 'CD'.repeat(48)

    const baseInput = {
      payoutAddress: payee,
      currentPayeeAddress: payee,
      customOperatorKey: true,
      currentOperatorIsWalletKey: false,
      operatorPublicKey: currentOp.toUpperCase(),
      currentOperatorPublicKey: currentOp,
      customVotingAddress: true,
      currentVotingIsWalletKey: false,
      votingAddress: voting,
      currentVotingAddress: voting,
      ownerAddress: owner,
      collateralAddress: collateral,
      network: 'testnet' as const,
    }

    const keepAll = resolveRegistrarUpdateDraft(baseInput)
    expect(keepAll).toEqual({
      dto: {
        operator: { kind: 'keep' },
        voting: { kind: 'keep' },
        payoutAddress: null,
      },
      error: null,
      payoutChoice: PayoutChoiceKind.Keep,
      operatorChoice: RegistrarKeyChoiceKind.Keep,
      votingChoice: RegistrarKeyChoiceKind.Keep,
    })

    const edited = resolveRegistrarUpdateDraft({
      ...baseInput,
      payoutAddress: ` ${newPayee} `,
      operatorPublicKey: ` ${newOp} `,
      votingAddress: ` ${newVoting} `,
    })
    expect(edited).toEqual({
      dto: {
        operator: { kind: 'external', publicKey: newOp.toLowerCase() },
        voting: { kind: 'external', address: newVoting },
        payoutAddress: newPayee,
      },
      error: null,
      payoutChoice: PayoutChoiceKind.Custom,
      operatorChoice: RegistrarKeyChoiceKind.External,
      votingChoice: RegistrarKeyChoiceKind.External,
    })

    const switchedToWalletKeys = resolveRegistrarUpdateDraft({
      ...baseInput,
      payoutAddress: voting,
      customOperatorKey: false,
      customVotingAddress: false,
    })
    expect(switchedToWalletKeys).toEqual({
      dto: {
        operator: { kind: 'wallet' },
        voting: { kind: 'wallet' },
        payoutAddress: voting,
      },
      error: null,
      payoutChoice: PayoutChoiceKind.Custom,
      operatorChoice: RegistrarKeyChoiceKind.Wallet,
      votingChoice: RegistrarKeyChoiceKind.Wallet,
    })

    const walletKeysKept = resolveRegistrarUpdateDraft({
      ...baseInput,
      customOperatorKey: false,
      currentOperatorIsWalletKey: true,
      operatorPublicKey: '',
      customVotingAddress: false,
      currentVotingIsWalletKey: true,
      votingAddress: '',
    })
    expect(walletKeysKept).toEqual({
      dto: {
        operator: { kind: 'keep' },
        voting: { kind: 'keep' },
        payoutAddress: null,
      },
      error: null,
      payoutChoice: PayoutChoiceKind.Keep,
      operatorChoice: RegistrarKeyChoiceKind.Keep,
      votingChoice: RegistrarKeyChoiceKind.Keep,
    })

    expect(
      resolveRegistrarUpdateDraft({
        ...baseInput,
        payoutAddress: voting,
        customOperatorKey: false,
        currentOperatorIsWalletKey: true,
        operatorPublicKey: '',
        customVotingAddress: false,
        currentVotingIsWalletKey: true,
        votingAddress: '',
      }).error,
    ).toContain('voting')

    const walletKeysCustomized = resolveRegistrarUpdateDraft({
      ...baseInput,
      customOperatorKey: true,
      currentOperatorIsWalletKey: true,
      operatorPublicKey: newOp,
      customVotingAddress: true,
      currentVotingIsWalletKey: true,
      votingAddress: newVoting,
    })
    expect(walletKeysCustomized).toEqual({
      dto: {
        operator: { kind: 'external', publicKey: newOp.toLowerCase() },
        voting: { kind: 'external', address: newVoting },
        payoutAddress: null,
      },
      error: null,
      payoutChoice: PayoutChoiceKind.Keep,
      operatorChoice: RegistrarKeyChoiceKind.External,
      votingChoice: RegistrarKeyChoiceKind.External,
    })

    expect(resolveRegistrarUpdateDraft({ ...baseInput, payoutAddress: '' }).error).toContain('payout')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, payoutAddress: 'not-an-address' }).error).toContain('payout')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, payoutAddress: owner }).error).toContain('owner')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, payoutAddress: voting }).error).toContain('voting')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, operatorPublicKey: '1234' }).error).toContain('96 hex')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, operatorPublicKey: '00'.repeat(48) }).error).toContain('96 hex')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, votingAddress: 'invalid-voting' }).error).toContain('voting')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, votingAddress: collateral }).error).toContain('collateral')
    expect(resolveRegistrarUpdateDraft({ ...baseInput, votingAddress: payee }).error).toContain('payout')
  })

  it('recognizes non-DIP-3 wallet receive/change owner and voting addresses across nodes and DAO voting', () => {
    const receiveOwner = 'yReceiveOwner1'
    const receiveVoting = 'yReceiveVoting1'
    const walletAddresses = new Set([receiveOwner, receiveVoting])
    const receiveNode: MasternodeDto = {
      ...regularNode,
      type: 'Evo',
      ownerKeyIndex: null,
      votingKeyIndex: null,
      operatorKeyIndex: null,
      ownerAddress: receiveOwner,
      votingAddress: receiveVoting,
      importedRoles: [],
      importedSigningRoles: [],
    }

    expect(canUpdateNodeRegistrar(receiveNode)).toBe(false)
    expect(canUpdateNodeRegistrar(receiveNode, walletAddresses)).toBe(true)
    expect(updateRegistrarDisabledReason(receiveNode, walletAddresses)).toBeUndefined()
    expect(hasVotingKey(receiveNode)).toBe(false)
    expect(hasVotingKey(receiveNode, walletAddresses)).toBe(true)
    expect(keyOriginBadge(receiveNode, 'owner', walletAddresses)).toEqual({
      variant: 'accent',
      text: NODE_DETAIL_COPY.walletKeyBadge,
    })
    expect(keyOriginBadge(receiveNode, 'voting', walletAddresses)).toEqual({
      variant: 'accent',
      text: NODE_DETAIL_COPY.walletKeyBadge,
    })
    expect(nodeRolePills(receiveNode, walletAddresses)).toEqual([
      expect.objectContaining({ role: 'owner', origin: 'wallet', canSign: true }),
      expect.objectContaining({ role: 'operator', origin: 'external', canSign: false }),
      expect.objectContaining({ role: 'voting', origin: 'wallet', canSign: true }),
    ])

    const share = makeShare({ ownerAddress: receiveOwner, keyIndex: null, imported: false, canSign: false })
    expect(isOwnedShare(share, walletAddresses)).toBe(true)
    expect(shareOriginBadge(share, walletAddresses)).toEqual({
      variant: 'accent',
      text: NODE_DETAIL_COPY.walletKeyBadge,
    })

    expect(classifyVotingMasternodes([receiveNode]).eligible).toEqual([])
    expect(classifyVotingMasternodes([receiveNode], walletAddresses).eligible).toEqual([receiveNode])
    expect(classifyPlatformVotingMasternodes([receiveNode]).eligible).toEqual([])
    expect(classifyPlatformVotingMasternodes([receiveNode], walletAddresses).eligible).toEqual([receiveNode])
  })

  it('uses Participate instead of Register for the Shared tab header action label', () => {
    expect(MASTERNODES_HEADER_COPY.registerButton).toBe('Register')
    expect(MASTERNODES_HEADER_COPY.participateButton).toBe('Participate')
  })
})

describe('nodeDetailCollateralDisplay', () => {
  it('shows address and outpoint when collateralAddress is present', () => {
    expect(nodeDetailCollateralDisplay({
      collateralAddress: 'yCollatAddr123',
      collateralTxid: 'aa'.repeat(32),
      collateralVout: 0,
      isShared: false,
      shares: null,
    })).toEqual({
      kind: 'address',
      primary: 'yCollatAddr123',
      outpoint: `${'aa'.repeat(32)}:0`,
    })
  })

  it('shows Shared collateral and outpoint when shared node has outpoint without single address', () => {
    expect(nodeDetailCollateralDisplay({
      collateralAddress: null,
      collateralTxid: 'bb'.repeat(32),
      collateralVout: 4,
      isShared: true,
      shares: [makeShare()],
    })).toEqual({
      kind: 'shared',
      primary: NODE_DETAIL_COPY.sharedRegistration,
      outpoint: `${'bb'.repeat(32)}:4`,
    })
  })

  it('shows outpoint directly when solo P2P node has external outpoint without collateralAddress', () => {
    expect(nodeDetailCollateralDisplay({
      collateralAddress: null,
      collateralTxid: 'cc'.repeat(32),
      collateralVout: 1,
      isShared: false,
      shares: null,
    })).toEqual({
      kind: 'outpoint',
      primary: `${'cc'.repeat(32)}:1`,
      outpoint: null,
    })
  })

  it('shows Pending index only when both collateralAddress and outpoint are missing', () => {
    expect(nodeDetailCollateralDisplay({
      collateralAddress: null,
      collateralTxid: null,
      collateralVout: null,
      isShared: false,
      shares: null,
    })).toEqual({
      kind: 'pending',
      primary: NODE_DETAIL_COPY.pendingIndex,
      outpoint: null,
    })
  })
})

describe('registration collateral selection and broadcast gate', () => {
  const coin = (txid: string, overrides: Partial<SelectableUtxo> = {}): SelectableUtxo => ({
    txid,
    vout: 0,
    address: 'yCollateral',
    satoshis: 100_000_000_000n,
    height: 150,
    timestamp: null,
    confirmations: 6,
    isLocked: false,
    ...overrides,
  })
  const dto: MasternodeRegistrationDto = {
    type: 'Regular',
    collateral: { txid: 'a'.repeat(64), vout: 0 },
    serviceAddress: null,
    payoutAddress: 'yPayout',
    operatorReward: 0,
    ownerAddress: null,
    votingAddress: null,
    operatorPublicKey: null,
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
  }
  const preview = { feeDuffs: 250n } as MasternodeRegistrationPreviewDto
  const gateInput = {
    selectedCoin: coin('a'.repeat(64)),
    dto,
    preview,
    customFeeError: null,
    previewLoading: false,
    previewRefreshing: false,
    previewError: null,
    broadcastError: null,
  }

  it('falls back to the first collateral coin only when no explicit outpoint is selected', () => {
    const first = coin('a'.repeat(64))
    const second = coin('b'.repeat(64))
    const missing = `${'c'.repeat(64)}:0`

    expect(resolveSelectedCollateralCoin('', [first, second])).toBe(first)
    expect(resolveSelectedCollateralCoin(`${second.txid}:0`, [first, second])).toBe(second)
    expect(resolveSelectedCollateralCoin(missing, [first, second])).toBeNull()
    expect(resolveSelectedCollateralCoin(COMBINE_COLLATERAL_SELECTION, [first, second])).toBeNull()
    expect(resolveSelectedCollateralCoin('', [])).toBeNull()

    const draft = { ...createInitialRegisterDraft('testnet'), collateralSource: 'prepare' as const }
    const implicit = validateRegistrationWizard({ ...draft, selectedCollateral: '' }, [first, second], [first, second], 'testnet')
    expect(implicit.step1Error).toBeNull()
    expect(implicit.selectedCoin).toBe(first)

    const explicitMissing = validateRegistrationWizard({ ...draft, selectedCollateral: missing }, [first, second], [first, second], 'testnet')
    expect(explicitMissing.step1Error).toBe('Create an internal collateral transfer or enter a manual outpoint')
    expect(explicitMissing.selectedCoin).toBeNull()
    expect(explicitMissing.dto).toBeNull()
  })

  it('unlocks broadcast only for a confirmed wallet collateral with a clean preview', () => {
    expect(resolveRegistrationBroadcastGate(gateInput)).toEqual({
      collateralConfirmed: true,
      collateralConfirming: false,
      manualCollateralUnverified: false,
      collateralErrorWaiting: false,
      awaitingCollateralConfirmation: false,
      showAuthorizeCard: true,
      showAuthorize: true,
      canBroadcast: true,
    })

    const refreshing = resolveRegistrationBroadcastGate({ ...gateInput, previewRefreshing: true })
    expect(refreshing.showAuthorizeCard).toBe(true)
    expect(refreshing.canBroadcast).toBe(false)

    const withoutDto = resolveRegistrationBroadcastGate({ ...gateInput, dto: null })
    expect(withoutDto.showAuthorizeCard).toBe(true)
    expect(withoutDto.showAuthorize).toBe(false)
    expect(withoutDto.canBroadcast).toBe(false)

    expect(resolveRegistrationBroadcastGate({ ...gateInput, customFeeError: 'Insufficient' }).canBroadcast).toBe(false)
    expect(resolveRegistrationBroadcastGate({ ...gateInput, previewLoading: true }).showAuthorizeCard).toBe(false)
    expect(resolveRegistrationBroadcastGate({ ...gateInput, preview: null }).showAuthorizeCard).toBe(false)
  })

  it('keeps broadcast locked while collateral is pending, unverified, or rejected as unconfirmed', () => {
    for (const pendingCoin of [coin('a'.repeat(64), { height: 0, confirmations: 0 }), coin('a'.repeat(64), { height: 150, confirmations: 0 })]) {
      const gate = resolveRegistrationBroadcastGate({ ...gateInput, selectedCoin: pendingCoin })
      expect(gate.collateralConfirmed).toBe(false)
      expect(gate.collateralConfirming).toBe(true)
      expect(gate.awaitingCollateralConfirmation).toBe(true)
      expect(gate.showAuthorizeCard).toBe(false)
      expect(gate.canBroadcast).toBe(false)
    }

    const unverified = resolveRegistrationBroadcastGate({ ...gateInput, selectedCoin: null })
    expect(unverified.manualCollateralUnverified).toBe(true)
    expect(unverified.collateralConfirming).toBe(false)
    expect(unverified.awaitingCollateralConfirmation).toBe(true)
    expect(unverified.canBroadcast).toBe(false)
    expect(resolveRegistrationBroadcastGate({ ...gateInput, selectedCoin: null, preview: null }).manualCollateralUnverified).toBe(false)

    const previewRejected = resolveRegistrationBroadcastGate({ ...gateInput, previewError: 'Collateral needs a confirmation first' })
    expect(previewRejected.collateralErrorWaiting).toBe(true)
    expect(previewRejected.canBroadcast).toBe(false)

    const broadcastRejected = resolveRegistrationBroadcastGate({ ...gateInput, broadcastError: 'collateral needs a confirmation first' })
    expect(broadcastRejected.collateralErrorWaiting).toBe(true)
    expect(broadcastRejected.showAuthorizeCard).toBe(false)

    const otherBroadcastError = resolveRegistrationBroadcastGate({ ...gateInput, broadcastError: 'Peer disconnected' })
    expect(otherBroadcastError.collateralErrorWaiting).toBe(false)
    expect(otherBroadcastError.canBroadcast).toBe(true)
  })

  it('retries the key preview with a placeholder node ID only for Evo wallet-derivation failures', () => {
    const keyError = 'No unused platform node key in this wallet: re-enter the wallet password to derive more'
    expect(KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID).toBe('1'.repeat(40))
    expect(shouldRetryKeyPreviewWithPlaceholderNodeId({ type: 'Evo', platformNodeId: null }, keyError)).toBe(true)
    expect(shouldRetryKeyPreviewWithPlaceholderNodeId({ type: 'Evo', platformNodeId: 'ab'.repeat(20) }, keyError)).toBe(false)
    expect(shouldRetryKeyPreviewWithPlaceholderNodeId({ type: 'Regular', platformNodeId: null }, keyError)).toBe(false)
    expect(shouldRetryKeyPreviewWithPlaceholderNodeId({ type: 'Evo', platformNodeId: null }, 'Collateral not found')).toBe(false)
  })
})
