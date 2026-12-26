import type { ConnectionType, ImportedMasternodeKeyDto, MasternodeDto, MasternodeKeyRole, OwnedMasternodeShareDto } from '@renderer/api/types'
import { DASH_UNIT, DUFFS_PER_DASH } from '@renderer/constants/balance'
import {
  MANAGE_KEYS_COPY,
  MASTERNODE_CHAIN_BADGES,
  MASTERNODE_KEY_ROLE_LABELS,
  MASTERNODE_LIST_COPY,
  MASTERNODE_META_SEPARATOR,
  MASTERNODE_TYPE_FILTER_OPTIONS,
  MASTERNODE_TYPE_ICON_TONES,
  NODES_TAB_COPY,
  NODE_CARD_COPY,
  NODE_DETAIL_COPY,
  NODE_MATCHED_FORMS,
  NODE_PAYOUT_COPY,
  NODE_ROLE_DOT_TONE_CLASSES,
  NODE_ROLE_PILL_TONE_CLASSES,
  NODE_SHARES_COPY,
  NODE_SHARES_FORMS,
  REMOVE_IMPORTED_KEYS_COPY,
  UNMATCHED_IMPORTED_KEYS_COPY,
} from '@renderer/constants/masternodeNodes'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  ENABLED_MASTERNODE_STATUS,
  EVO_MASTERNODE_TYPE,
  MASTERNODE_COLLATERAL_DUFFS,
  MASTERNODE_STATUS_PILLS,
  MASTERNODE_STATUS_PILL_CLASSES,
  MASTERNODE_TYPE_PILL_CLASSES,
  NODE_SEGMENT_LABELS,
  POSE_BANNED_MASTERNODE_STATUS,
  REGISTERING_MASTERNODE_STATUS,
  REGULAR_MASTERNODE_TYPE,
  SHARE_BASIS_DIVISOR,
  SHARE_BASIS_POINTS,
  SHARE_PERCENT_SCALE,
  UNASSIGNED_SERVICE_ADDRESS,
  UNIX_SECOND_MS,
  UNKNOWN_MASTERNODE_STATUS,
  UNKNOWN_MASTERNODE_TYPE,
} from '@renderer/constants/masternodes'
import { MasternodeViewMode, NodeSegment } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { CustomBadgeProps } from '@renderer/types/CustomBadge'
import type {
  MasternodeShareSummary,
  MasternodeTypeFilter,
  NodeAccessDisplay,
  NodeDetailCollateralDisplay,
  NodeRoleOrigin,
  NodeRolePill,
  NodeStakeDisplay,
  ServiceDisplayParts,
} from '@renderer/types/MasternodeNodes'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { davToDash } from './balance'
import { countLabel } from './countLabel'
import { blsLegacyHexFromBasicHex } from './masternodeBls'
import { formatAgo } from './timeLeft'

const WALLET_ROLE_ORDER: readonly MasternodeKeyRole[] = ['owner', 'operator', 'voting']

function roleKeyIndex(node: MasternodeDto, role: MasternodeKeyRole): number | null {
  switch (role) {
    case 'owner': return node.ownerKeyIndex
    case 'voting': return node.votingKeyIndex
    case 'operator': return node.operatorKeyIndex
  }
}

export function isSharedNode(node: Pick<MasternodeDto, 'isShared' | 'shares'>): boolean {
  return node.isShared === true || (node.shares != null && node.shares.length > 0)
}

export function soloMasternodes(nodes: MasternodeDto[]): MasternodeDto[] {
  return nodes.filter(node => !isSharedNode(node))
}

export function sharedMasternodes(nodes: MasternodeDto[]): MasternodeDto[] {
  return nodes.filter(isSharedNode)
}

export function isOwnedShare(share: OwnedMasternodeShareDto, walletAddresses?: ReadonlySet<string>): boolean {
  return share.keyIndex != null || share.imported || (walletAddresses?.has(share.ownerAddress) ?? false)
}

export function hasVotingKey(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  return node.votingKeyIndex != null
    || node.importedRoles.includes('voting')
    || (node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false))
}

export function hasSignableVotingKey(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  return node.votingKeyIndex != null
    || node.importedSigningRoles.includes('voting')
    || (node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false))
}

export function hasRoleInWallet(node: MasternodeDto, role: MasternodeKeyRole, walletAddresses?: ReadonlySet<string>): boolean {
  if (roleKeyIndex(node, role) != null || node.importedRoles.includes(role)) return true
  if (role === 'owner' && node.ownerAddress != null && (walletAddresses?.has(node.ownerAddress) ?? false)) return true
  if (role === 'voting' && node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false)) return true
  return role === 'owner' && (node.shares?.some(share => isOwnedShare(share, walletAddresses)) ?? false)
}

export function nodeWalletRoles(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): MasternodeKeyRole[] {
  return WALLET_ROLE_ORDER.filter(role => hasRoleInWallet(node, role, walletAddresses))
}

export function nodeRolesLabel(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): string {
  const roles = nodeWalletRoles(node, walletAddresses)
  return roles.length > 0
    ? roles.map(role => MASTERNODE_KEY_ROLE_LABELS[role]).join(MASTERNODE_META_SEPARATOR)
    : NODE_DETAIL_COPY.collateral
}

export function nodeVotingAccessLabel(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): string {
  if (node.votingKeyIndex != null || (node.votingAddress !== '' && (walletAddresses?.has(node.votingAddress) ?? false))) {
    return NODE_DETAIL_COPY.votingKeyStored
  }
  if (node.importedSigningRoles.includes('voting')) return NODE_DETAIL_COPY.votingKeyImported
  if (node.importedRoles.includes('voting')) return NODE_DETAIL_COPY.votingKeyImportedWatchOnly
  return NODE_DETAIL_COPY.votingKeyMissing
}

function isRoleAddressOwnedByWallet(node: MasternodeDto, role: MasternodeKeyRole, walletAddresses?: ReadonlySet<string>): boolean {
  if (walletAddresses == null || walletAddresses.size === 0) return false
  if (role === 'owner') return node.ownerAddress != null && walletAddresses.has(node.ownerAddress)
  if (role === 'voting') return node.votingAddress !== '' && walletAddresses.has(node.votingAddress)
  return false
}

export function keyOriginBadge(
  node: MasternodeDto,
  role: MasternodeKeyRole,
  walletAddresses?: ReadonlySet<string>,
): Pick<CustomBadgeProps, 'variant' | 'text'> {
  if (roleKeyIndex(node, role) != null || isRoleAddressOwnedByWallet(node, role, walletAddresses)) {
    return { variant: 'accent', text: NODE_DETAIL_COPY.walletKeyBadge }
  }
  if (node.importedSigningRoles.includes(role)) return { variant: 'accent', text: NODE_DETAIL_COPY.importedKeyBadge }
  if (node.importedRoles.includes(role)) return { variant: 'muted', text: NODE_DETAIL_COPY.importedWatchOnlyBadge }
  return { variant: 'muted', text: NODE_DETAIL_COPY.externalKeyBadge }
}

export function shareOriginBadge(
  share: OwnedMasternodeShareDto,
  walletAddresses?: ReadonlySet<string>,
): Pick<CustomBadgeProps, 'variant' | 'text'> {
  if (share.keyIndex != null || (!share.imported && (walletAddresses?.has(share.ownerAddress) ?? false))) {
    return { variant: 'accent', text: NODE_DETAIL_COPY.walletKeyBadge }
  }
  if (share.imported) {
    return share.canSign
      ? { variant: 'accent', text: NODE_DETAIL_COPY.importedKeyBadge }
      : { variant: 'muted', text: NODE_DETAIL_COPY.importedWatchOnlyBadge }
  }
  return { variant: 'muted', text: NODE_DETAIL_COPY.externalKeyBadge }
}

export function shareRatio(amountDuffs: bigint, totalDuffs: bigint): number {
  return totalDuffs > 0n ? Number((amountDuffs * SHARE_BASIS_POINTS) / totalDuffs) / SHARE_BASIS_DIVISOR : 0
}

export function formatSharePercent(ratio: number): string {
  return `${Number((ratio * SHARE_PERCENT_SCALE).toFixed(2))}%`
}

export function calculateShareSummary(
  shares: OwnedMasternodeShareDto[] | null,
  walletAddresses?: ReadonlySet<string>,
): MasternodeShareSummary | null {
  if (shares == null || shares.length === 0) return null
  let totalDuffs = 0n
  let ownedDuffs = 0n
  let ownedCount = 0
  for (const share of shares) {
    totalDuffs += share.amountDuffs
    if (isOwnedShare(share, walletAddresses)) {
      ownedDuffs += share.amountDuffs
      ownedCount++
    }
  }
  return {
    totalDuffs,
    ownedDuffs,
    ownedCount,
    totalCount: shares.length,
    ownedRatio: shareRatio(ownedDuffs, totalDuffs),
  }
}

export function formatOwnedShareStake(summary: MasternodeShareSummary): string {
  return `${davToDash(summary.ownedDuffs)} / ${davToDash(summary.totalDuffs)} ${DASH_UNIT} (${formatSharePercent(summary.ownedRatio)})`
}

export function nodeAccessDisplay(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): NodeAccessDisplay {
  if (node.status === REGISTERING_MASTERNODE_STATUS) {
    return {
      primary: NODE_DETAIL_COPY.pendingRegistrationPrimary,
      secondary: NODE_DETAIL_COPY.pendingRegistrationSecondary,
    }
  }
  if (isSharedNode(node)) {
    const summary = calculateShareSummary(node.shares, walletAddresses)
    if (summary != null && summary.ownedDuffs > 0n) {
      return {
        primary: formatOwnedShareStake(summary),
        secondary: `${summary.ownedCount} ${NODE_SHARES_COPY.ofShares} ${countLabel(summary.totalCount, NODE_SHARES_FORMS)}${hasVotingKey(node, walletAddresses) ? `${MASTERNODE_META_SEPARATOR}${MASTERNODE_KEY_ROLE_LABELS.voting}` : ''}`,
      }
    }
    if (summary != null) {
      return {
        primary: nodeRolesLabel(node, walletAddresses),
        secondary: `0 ${NODE_SHARES_COPY.ofShares} ${countLabel(summary.totalCount, NODE_SHARES_FORMS)}${MASTERNODE_META_SEPARATOR}${nodeVotingAccessLabel(node, walletAddresses)}`,
      }
    }
    return {
      primary: nodeRolesLabel(node, walletAddresses),
      secondary: `${NODE_SHARES_COPY.sharedCollateral}${MASTERNODE_META_SEPARATOR}${nodeVotingAccessLabel(node, walletAddresses)}`,
    }
  }
  return {
    primary: nodeRolesLabel(node, walletAddresses),
    secondary: nodeVotingAccessLabel(node, walletAddresses),
  }
}

export function formatServiceAddress(serviceAddress: string | null): string {
  const trimmed = serviceAddress?.trim() ?? ''
  if (trimmed === '' || trimmed === UNASSIGNED_SERVICE_ADDRESS) return NODE_DETAIL_COPY.unassignedService
  return trimmed
}

export function splitServiceDisplay(serviceAddress: string | null): ServiceDisplayParts {
  const formatted = formatServiceAddress(serviceAddress)
  if (formatted === NODE_DETAIL_COPY.unassignedService) {
    return { host: formatted, port: null, assigned: false }
  }
  const colonIndex = formatted.lastIndexOf(':')
  if (colonIndex > 0 && colonIndex > formatted.lastIndexOf(']')) {
    return {
      host: formatted.slice(0, colonIndex),
      port: formatted.slice(colonIndex),
      assigned: true,
    }
  }
  return { host: formatted, port: null, assigned: true }
}

function soloCollateralDuffs(type: string): bigint {
  if (type === EVO_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Evo
  if (type === REGULAR_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Regular
  return 0n
}

export function isOwnedSoloNode(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  if (hasRoleInWallet(node, 'owner', walletAddresses)) return true
  if (node.collateralAddress != null && (walletAddresses?.has(node.collateralAddress) ?? false)) return true
  return node.importedRoles.length === 0
    && node.ownerKeyIndex == null
    && node.votingKeyIndex == null
    && node.operatorKeyIndex == null
}

export function calculateTabStakeDuffs(
  nodes: MasternodeDto[],
  isSharedTab: boolean,
  walletAddresses?: ReadonlySet<string>,
): bigint {
  let total = 0n
  for (const node of nodes) {
    if (isSharedTab) {
      total += calculateShareSummary(node.shares, walletAddresses)?.ownedDuffs ?? 0n
    } else if (isOwnedSoloNode(node, walletAddresses)) {
      total += soloCollateralDuffs(node.type)
    }
  }
  return total
}

export function formatStakeDashLabel(duffs: bigint): string {
  const sign = duffs < 0n ? '-' : ''
  const abs = duffs < 0n ? -duffs : duffs
  const whole = abs / DUFFS_PER_DASH
  const frac = abs % DUFFS_PER_DASH
  const wholeLabel = whole.toLocaleString('en-US')
  if (frac === 0n) return `${sign}${wholeLabel} ${DASH_UNIT}`
  const fracLabel = frac.toString().padStart(8, '0').replace(/0+$/, '')
  return `${sign}${wholeLabel}.${fracLabel} ${DASH_UNIT}`
}

export function nodeStakeDisplay(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): NodeStakeDisplay {
  if (isSharedNode(node)) {
    const summary = calculateShareSummary(node.shares, walletAddresses)
    if (summary != null) {
      return {
        percentLabel: formatSharePercent(summary.ownedRatio),
        amountLabel: formatStakeDashLabel(summary.ownedDuffs),
        ratio: summary.ownedRatio,
        isStake: true,
      }
    }
    return {
      percentLabel: MASTERNODE_LIST_COPY.watchOnlyStakePercent,
      amountLabel: NODE_DETAIL_COPY.pendingIndex,
      ratio: 0,
      isStake: true,
    }
  }
  if (isOwnedSoloNode(node, walletAddresses)) {
    const duffs = soloCollateralDuffs(node.type)
    return {
      percentLabel: MASTERNODE_LIST_COPY.fullStakePercent,
      amountLabel: duffs > 0n ? formatStakeDashLabel(duffs) : NODE_DETAIL_COPY.unavailable,
      ratio: 1,
      isStake: false,
    }
  }
  const firstRole = nodeWalletRoles(node, walletAddresses)[0]
  return {
    percentLabel: MASTERNODE_LIST_COPY.watchOnlyStakePercent,
    amountLabel: firstRole != null ? MASTERNODE_KEY_ROLE_LABELS[firstRole] : NODE_CARD_COPY.watchOnlyOriginShort,
    ratio: 0,
    isStake: false,
  }
}

export function nodeSegmentOptions(
  nodes: MasternodeDto[],
  query: string,
  typeFilter: MasternodeTypeFilter = 'all',
): SegmentOption<NodeSegment>[] {
  return Object.values(NodeSegment).map(value => ({
    value,
    label: `${NODE_SEGMENT_LABELS[value]}${MASTERNODE_META_SEPARATOR}${filterNodes(nodes, query, value, typeFilter).length}`,
  }))
}

export function nodeTypeFilterOptions(
  nodes: MasternodeDto[],
  query: string,
  segment: NodeSegment = NodeSegment.All,
): SegmentOption<MasternodeTypeFilter>[] {
  return MASTERNODE_TYPE_FILTER_OPTIONS.map(option => ({
    value: option.value,
    label: `${option.label}${MASTERNODE_META_SEPARATOR}${filterNodes(nodes, query, segment, option.value).length}`,
  }))
}

export function isActiveMasternode(node: Pick<MasternodeDto, 'status'>): boolean {
  return node.status === ENABLED_MASTERNODE_STATUS
}

export function isBannedMasternode(node: Pick<MasternodeDto, 'status'>): boolean {
  return node.status !== ENABLED_MASTERNODE_STATUS
    && node.status !== REGISTERING_MASTERNODE_STATUS
    && node.status !== DISSOLVING_MASTERNODE_STATUS
    && node.status !== DISSOLVED_MASTERNODE_STATUS
    && node.status !== UNKNOWN_MASTERNODE_STATUS
}

export function filterNodes(
  nodes: MasternodeDto[],
  query: string,
  segment: NodeSegment = NodeSegment.All,
  typeFilter: MasternodeTypeFilter = 'all',
): MasternodeDto[] {
  const needle = query.trim().toLowerCase()
  return nodes.filter(node => {
    if (typeFilter !== 'all' && node.type !== typeFilter) return false
    if (needle !== '') {
      const fields = [
        node.proTxHash,
        node.serviceAddress,
        node.ownerAddress,
        node.payeeAddress,
        node.collateralAddress,
        ...(node.shares?.map(share => share.ownerAddress) ?? []),
      ]
      if (!fields.some(value => value != null && value.toLowerCase().includes(needle))) return false
    }
    switch (segment) {
      case NodeSegment.Active: return isActiveMasternode(node)
      case NodeSegment.Banned: return isBannedMasternode(node)
      default: return true
    }
  }).sort((a, b) => {
    const aPending = a.status === REGISTERING_MASTERNODE_STATUS ? 0 : 1
    const bPending = b.status === REGISTERING_MASTERNODE_STATUS ? 0 : 1
    if (aPending !== bPending) return aPending - bPending
    return a.proTxHash.localeCompare(b.proTxHash)
  })
}

export function masternodeStatus(status: string) {
  return MASTERNODE_STATUS_PILLS.get(status) ?? { tone: StatusPillTone.Inactive, label: status }
}

export function masternodeStatusPillClass(status: string): string {
  switch (status) {
    case ENABLED_MASTERNODE_STATUS: return MASTERNODE_STATUS_PILL_CLASSES[ENABLED_MASTERNODE_STATUS]
    case POSE_BANNED_MASTERNODE_STATUS: return MASTERNODE_STATUS_PILL_CLASSES[POSE_BANNED_MASTERNODE_STATUS]
    case REGISTERING_MASTERNODE_STATUS: return MASTERNODE_STATUS_PILL_CLASSES[REGISTERING_MASTERNODE_STATUS]
    case DISSOLVING_MASTERNODE_STATUS: return MASTERNODE_STATUS_PILL_CLASSES[DISSOLVING_MASTERNODE_STATUS]
    case DISSOLVED_MASTERNODE_STATUS: return MASTERNODE_STATUS_PILL_CLASSES[DISSOLVED_MASTERNODE_STATUS]
    default: return MASTERNODE_STATUS_PILL_CLASSES.default
  }
}

export function masternodeType(type: string): Pick<CustomBadgeProps, 'variant' | 'text'> {
  if (type === EVO_MASTERNODE_TYPE) return { variant: 'accent', text: MASTERNODE_LIST_COPY.evoTypeLabel }
  return { variant: 'muted', text: type === REGULAR_MASTERNODE_TYPE ? MASTERNODE_LIST_COPY.regularTypeLabel : type }
}

export function masternodeTypePillClass(type: string): string {
  return type === EVO_MASTERNODE_TYPE
    ? MASTERNODE_TYPE_PILL_CLASSES[EVO_MASTERNODE_TYPE]
    : MASTERNODE_TYPE_PILL_CLASSES.default
}

export function masternodeTypeIconToneClass(type: string): string {
  if (type === EVO_MASTERNODE_TYPE) return MASTERNODE_TYPE_ICON_TONES.evo
  if (type === REGULAR_MASTERNODE_TYPE) return MASTERNODE_TYPE_ICON_TONES.regular
  return MASTERNODE_TYPE_ICON_TONES.unknown
}

export function sharedOwnershipBadgeText(summary: MasternodeShareSummary | null): string {
  return summary != null
    ? `${NODE_DETAIL_COPY.sharedBadge}${MASTERNODE_META_SEPARATOR}${formatSharePercent(summary.ownedRatio)}`
    : NODE_DETAIL_COPY.sharedBadge
}

export function rolePillToneClass(origin: NodeRoleOrigin): string {
  return NODE_ROLE_PILL_TONE_CLASSES[origin]
}

export function roleDotToneClass(origin: NodeRoleOrigin): string {
  return NODE_ROLE_DOT_TONE_CLASSES[origin]
}

export function masternodeChainBadge(type: string) {
  return MASTERNODE_CHAIN_BADGES[type] ?? { text: type.toLowerCase(), label: type, className: '' }
}

export function formatBlockHeight(height: number): string {
  return `${NODE_DETAIL_COPY.heightPrefix}${height.toLocaleString('en-US')}`
}

export function emptyNodesDescription(connectionMode: ConnectionType, discovered: boolean): string {
  if (connectionMode === 'p2p' && !discovered) return NODES_TAB_COPY.p2pSyncing
  if (connectionMode === 'rpc') return NODES_TAB_COPY.rpcEmptyDescription
  return NODES_TAB_COPY.emptyDescription
}

export function emptySharedNodesDescription(connectionMode: ConnectionType, discovered: boolean): string {
  if (connectionMode === 'p2p' && !discovered) return NODES_TAB_COPY.p2pSyncing
  return MASTERNODE_LIST_COPY.sharedEmptyDescription
}

export function importedKeyStatusMessage(matched: MasternodeDto[] | null, connectionMode: ConnectionType, role: MasternodeKeyRole): string {
  if (connectionMode === 'rpc' && role === 'owner' && matched != null && matched.length === 0) return MANAGE_KEYS_COPY.keySavedForP2PNotice
  if (matched == null) return MANAGE_KEYS_COPY.keyImportedNotice
  return `${MANAGE_KEYS_COPY.keyImportedNotice} (${countLabel(matched.length, NODE_MATCHED_FORMS)})`
}

export function canUpdateNodeRegistrar(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): boolean {
  if (
    isSharedNode(node)
    || node.status === REGISTERING_MASTERNODE_STATUS
    || node.status === DISSOLVING_MASTERNODE_STATUS
    || node.status === DISSOLVED_MASTERNODE_STATUS
  ) {
    return false
  }
  return node.ownerKeyIndex != null
    || node.importedSigningRoles.includes('owner')
    || (node.ownerAddress != null && (walletAddresses?.has(node.ownerAddress) ?? false))
}

export function updateRegistrarDisabledReason(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): string | undefined {
  if (canUpdateNodeRegistrar(node, walletAddresses)) return undefined
  if (node.status === DISSOLVED_MASTERNODE_STATUS) return NODE_DETAIL_COPY.dissolvedDisabledReason
  if (node.status === DISSOLVING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingDissolutionSecondary
  if (isSharedNode(node)) return NODE_DETAIL_COPY.sharedUpdateRegistrarUnsupported
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingRegistrationSecondary
  return NODE_DETAIL_COPY.ownerKeyRequired
}

export function canUpdateNodeService(node: MasternodeDto): boolean {
  if (node.status === DISSOLVING_MASTERNODE_STATUS || node.status === DISSOLVED_MASTERNODE_STATUS) return false
  return node.operatorKeyIndex != null || node.importedSigningRoles.includes('operator')
}

export function updateServiceDisabledReason(node: MasternodeDto): string | undefined {
  if (node.status === DISSOLVED_MASTERNODE_STATUS) return NODE_DETAIL_COPY.dissolvedDisabledReason
  if (node.status === DISSOLVING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingDissolutionSecondary
  return canUpdateNodeService(node) ? undefined : NODE_DETAIL_COPY.operatorKeyRequired
}

export function canRevokeNode(node: MasternodeDto): boolean {
  if (node.status === DISSOLVING_MASTERNODE_STATUS || node.status === DISSOLVED_MASTERNODE_STATUS) return false
  return !isSharedNode(node) && (node.operatorKeyIndex != null || node.importedSigningRoles.includes('operator'))
}

export function revokeNodeDisabledReason(node: MasternodeDto): string | undefined {
  if (canRevokeNode(node)) return undefined
  if (node.status === DISSOLVED_MASTERNODE_STATUS) return NODE_DETAIL_COPY.dissolvedDisabledReason
  if (node.status === DISSOLVING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingDissolutionSecondary
  return isSharedNode(node) ? NODE_DETAIL_COPY.sharedRevokeUnsupported : NODE_DETAIL_COPY.operatorKeyRequired
}

export function nodeImportedKeys(
  node: MasternodeDto,
  importedKeys: ImportedMasternodeKeyDto[],
): ImportedMasternodeKeyDto[] {
  const operatorHex = node.operatorPublicKey.trim().toLowerCase()
  return importedKeys.filter((key) => {
    switch (key.role) {
      case 'owner':
        return node.ownerAddress === key.publicKey
          || (node.shares?.some(share => share.ownerAddress === key.publicKey) ?? false)
      case 'voting':
        return node.votingAddress === key.publicKey
      case 'operator': {
        const basicHex = key.publicKey.trim().toLowerCase()
        if (operatorHex === '' || basicHex === '') return false
        return operatorHex === basicHex || operatorHex === blsLegacyHexFromBasicHex(basicHex)
      }
    }
  })
}

export function parseMasternodeViewMode(raw: string | null | undefined): MasternodeViewMode {
  return raw === MasternodeViewMode.List ? MasternodeViewMode.List : MasternodeViewMode.Cards
}

export function nodeCustomLabel(
  node: MasternodeDto,
  labelsByAddress?: ReadonlyMap<string, string>,
  walletAddresses?: ReadonlySet<string>,
): string | null {
  if (labelsByAddress == null || labelsByAddress.size === 0) return null
  const candidates = [
    node.collateralAddress,
    !isSharedNode(node) ? node.payeeAddress : null,
    ...(node.shares?.filter(share => isOwnedShare(share, walletAddresses)).map(share => share.ownerAddress) ?? []),
  ]
  for (const address of candidates) {
    if (address == null) continue
    const trimmed = labelsByAddress.get(address)?.trim() ?? ''
    if (trimmed !== '') return trimmed
  }
  return null
}

export function nodeCardTitle(
  node: MasternodeDto,
  labelsByAddress?: ReadonlyMap<string, string>,
  walletAddresses?: ReadonlySet<string>,
): string {
  const custom = nodeCustomLabel(node, labelsByAddress, walletAddresses)
  if (custom != null) return custom
  if (node.type === EVO_MASTERNODE_TYPE) return NODE_CARD_COPY.evoTitle
  if (node.type === UNKNOWN_MASTERNODE_TYPE) return NODE_DETAIL_COPY.typeTitle
  return NODE_CARD_COPY.regularTitle
}

export function nodeCollateralDisplay(type: string): string {
  if (type === UNKNOWN_MASTERNODE_TYPE) return NODE_DETAIL_COPY.unavailable
  return type === EVO_MASTERNODE_TYPE ? NODE_CARD_COPY.evoCollateral : NODE_CARD_COPY.regularCollateral
}

/** Format collateral label/outpoint for NodeDetail without falling back to Pending index once outpoint is known. */
export function nodeDetailCollateralDisplay(
  node: Pick<MasternodeDto, 'collateralAddress' | 'collateralTxid' | 'collateralVout' | 'isShared' | 'shares'>,
): NodeDetailCollateralDisplay {
  const outpoint = node.collateralTxid != null && node.collateralVout != null
    ? `${node.collateralTxid}:${node.collateralVout}`
    : null
  if (node.collateralAddress != null) {
    return { kind: 'address', primary: node.collateralAddress, outpoint }
  }
  if (outpoint != null) {
    if (isSharedNode(node)) {
      return { kind: 'shared', primary: NODE_DETAIL_COPY.sharedRegistration, outpoint }
    }
    return { kind: 'outpoint', primary: outpoint, outpoint: null }
  }
  return { kind: 'pending', primary: NODE_DETAIL_COPY.pendingIndex, outpoint: null }
}

export function nodeVotingWeightDisplay(type: string): string {
  if (type === UNKNOWN_MASTERNODE_TYPE) return NODE_DETAIL_COPY.unavailable
  return type === EVO_MASTERNODE_TYPE ? NODE_CARD_COPY.evoVotingWeight : NODE_CARD_COPY.regularVotingWeight
}

export function nodeLastPaidDisplay(node: MasternodeDto): string {
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_CARD_COPY.awaitingConfirmation
  if (node.lastPaidBlock == null) return NODE_DETAIL_COPY.unavailable
  if (node.lastPaidBlock <= 0) return NODE_CARD_COPY.neverPaid
  return formatBlockHeight(node.lastPaidBlock)
}

export function nodeLastPaidAgo(node: MasternodeDto, now: number): string | null {
  if (node.status === REGISTERING_MASTERNODE_STATUS) return null
  if (node.lastPaidBlock != null && node.lastPaidBlock <= 0) return null
  if (node.lastPaidTime == null || !Number.isFinite(node.lastPaidTime) || node.lastPaidTime <= 0) return null
  return formatAgo(node.lastPaidTime * UNIX_SECOND_MS, now)
}

export function nodeLastPayoutLabel(
  node: Pick<MasternodeDto, 'lastPaidTime' | 'lastPaidBlock'>,
  now: number,
): string {
  if (node.lastPaidTime != null && Number.isFinite(node.lastPaidTime) && node.lastPaidTime > 0) {
    return `${NODE_PAYOUT_COPY.paidPrefix} ${formatAgo(node.lastPaidTime * UNIX_SECOND_MS, now)}`
  }
  if (node.lastPaidBlock === 0) return NODE_PAYOUT_COPY.neverPaid
  if (node.lastPaidBlock != null && node.lastPaidBlock > 0) {
    return `${NODE_PAYOUT_COPY.paidPrefix} ${formatBlockHeight(node.lastPaidBlock)}`
  }
  return NODE_PAYOUT_COPY.noPayoutsYet
}

export function nodePosePenaltyLabel(posePenaltyScore: number | null | undefined): string | null {
  if (posePenaltyScore == null || !Number.isFinite(posePenaltyScore) || posePenaltyScore <= 0) return null
  return `${NODE_CARD_COPY.posePenaltyPrefix} ${posePenaltyScore}`
}

function resolveRoleOrigin(
  node: MasternodeDto,
  role: MasternodeKeyRole,
  walletAddresses?: ReadonlySet<string>,
): NodeRoleOrigin {
  if (isSharedNode(node) && role === 'owner') {
    const ownedShares = node.shares?.filter(share => isOwnedShare(share, walletAddresses)) ?? []
    if (ownedShares.some(share => share.keyIndex != null || (walletAddresses?.has(share.ownerAddress) ?? false))) {
      return 'wallet'
    }
    if (ownedShares.some(share => share.imported && share.canSign)) return 'imported'
    if (ownedShares.length > 0) return 'watch-only'
    return 'external'
  }
  if (roleKeyIndex(node, role) != null || isRoleAddressOwnedByWallet(node, role, walletAddresses)) return 'wallet'
  if (node.importedSigningRoles.includes(role)) return 'imported'
  if (node.importedRoles.includes(role)) return 'watch-only'
  return 'external'
}

function rolePillFromOrigin(role: MasternodeKeyRole, origin: NodeRoleOrigin): NodeRolePill {
  const label = MASTERNODE_KEY_ROLE_LABELS[role]
  switch (origin) {
    case 'wallet':
      return { role, label, origin, originLabel: NODE_CARD_COPY.walletOriginShort, inWallet: true, canSign: true }
    case 'imported':
      return { role, label, origin, originLabel: NODE_CARD_COPY.importedOriginShort, inWallet: true, canSign: true }
    case 'watch-only':
      return { role, label, origin, originLabel: NODE_CARD_COPY.watchOnlyOriginShort, inWallet: true, canSign: false }
    case 'external':
      return { role, label, origin, originLabel: NODE_CARD_COPY.externalOriginShort, inWallet: false, canSign: false }
  }
}

export function nodeRolePills(node: MasternodeDto, walletAddresses?: ReadonlySet<string>): NodeRolePill[] {
  return WALLET_ROLE_ORDER.map(role => rolePillFromOrigin(role, resolveRoleOrigin(node, role, walletAddresses)))
}

export function importedKeyRowId(key: Pick<ImportedMasternodeKeyDto, 'role' | 'publicKey'>): string {
  return `${key.role}:${key.publicKey}`
}

export function unmatchedImportedKeysTitle(count: number): string {
  return count === 1
    ? UNMATCHED_IMPORTED_KEYS_COPY.bannerSingle
    : UNMATCHED_IMPORTED_KEYS_COPY.bannerPlural.replace('{count}', String(count))
}

export function removeImportedKeysConfirmLabel(count: number, removing: boolean): string {
  if (removing) return REMOVE_IMPORTED_KEYS_COPY.removing
  return count === 1
    ? REMOVE_IMPORTED_KEYS_COPY.confirmSingle
    : REMOVE_IMPORTED_KEYS_COPY.confirmPlural.replace('{count}', String(count))
}

export function hasUnmatchedRpcOwnerKey(keys: ImportedMasternodeKeyDto[], connectionMode: ConnectionType): boolean {
  return connectionMode === 'rpc' && keys.some(key => key.role === 'owner')
}
