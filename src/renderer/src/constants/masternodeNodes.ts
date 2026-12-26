import type { MasternodeKeyRole, RevocationReason } from '@renderer/api/types'
import { EVO_MASTERNODE_TYPE, REGULAR_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { TRANSACTION_KIND_BADGES } from '@renderer/constants/transactionKindBadges'
import { MasternodeViewMode, PayoutChoiceKind, RegistrarKeyChoiceKind } from '@renderer/enums/Masternodes'
import type { MasternodeTypeFilter, MasternodeTypeIconSize, NodeRoleOrigin } from '@renderer/types/MasternodeNodes'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import type { TransactionKindBadge } from '@renderer/types/TransactionKindBadge'

export const MASTERNODE_META_SEPARATOR = ' · '

export const MASTERNODE_VIEW_MODE_STORAGE_KEY = 'masternodes.viewMode'

export const MASTERNODE_CARDS_GRID = 'grid grid-cols-1 md:grid-cols-2 min-[1180px]:grid-cols-3! gap-3'

export const NODE_CARD_COPY = {
  viewModeLabel: 'View mode',
  cardsViewLabel: 'Cards view',
  listViewLabel: 'List view',
  regularTitle: 'Regular Masternode',
  evoTitle: 'Evonode',
  collateralLabel: 'Collateral',
  regularCollateral: '1,000 DASH',
  evoCollateral: '4,000 DASH',
  votingWeightLabel: 'Governance',
  regularVotingWeight: '1× vote',
  evoVotingWeight: '4× vote',
  lastPaidLabel: 'Last paid',
  neverPaid: 'Never',
  awaitingConfirmation: 'Pending',
  posePenaltyPrefix: 'PoSe',
  proTxHashLabel: 'ProTxHash',
  serviceLabel: 'Service',
  payoutLabel: 'Payout',
  yourStakeLabel: 'Your stake',
  rolesLabel: 'Keys',
  walletOriginShort: 'Wallet',
  importedOriginShort: 'Imported',
  watchOnlyOriginShort: 'Watch-only',
  externalOriginShort: 'External',
} as const

export const MASTERNODE_VIEW_MODE_OPTIONS = [
  { value: MasternodeViewMode.List, label: NODE_CARD_COPY.listViewLabel },
  { value: MasternodeViewMode.Cards, label: NODE_CARD_COPY.cardsViewLabel },
] as const

export const NODES_TAB_COPY = {
  searchPlaceholder: 'ProTxHash, service or owner address',
  searchLabel: 'Search nodes',
  segmentsLabel: 'Node filter',
  emptyTitle: 'No masternodes discovered',
  emptyDescription: 'Masternodes and shared masternode shares linked to this wallet’s keys or collateral appear here after discovery.',
  rpcEmptyDescription: 'Masternodes linked to this wallet appear here after discovery. Shared masternode shares not yet indexed by the provider load immediately in P2P mode.',
  p2pSyncing: 'Waiting for the network masternode list to sync…',
  p2pDiscovery: 'Waiting for the network masternode list or no masternodes linked to this wallet yet.',
  rpcSharedTitle: 'Share breakdown pending indexing',
  rpcSharedDescription: 'Individual share amounts and owner addresses load once indexed by the provider, or immediately via P2P registration indexing.',
  switchToP2P: 'Switch to P2P',
  noMatch: 'No nodes match',
  clearSearch: 'Clear search',
  addMasternodeButton: 'Add masternode',
  registerButton: 'Register masternode',
  importedKeysButton: 'Imported keys',
} as const

export const ADD_MASTERNODE_OPTION_CARD_CLASS = 'w-full flex items-center justify-between gap-3 rounded-[.9375rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block-5 hover:dash-block-accent-5 hover:border-dash-brand dark:hover:border-dash-mint p-4 text-left transition-colors cursor-pointer'

export const ADD_MASTERNODE_MODAL_COPY = {
  title: 'Add masternode',
  description: 'Register a new masternode on-chain or import existing masternode keys to track and manage nodes.',
  registerTitle: 'Register masternode',
  registerDescription: 'Create a ProRegTx for a Regular (1,000 DASH) or Evonode (4,000 DASH) collateral.',
  importTitle: 'Import keys',
  importDescription: 'Paste Owner, Voting (WIF) or Operator (BLS) private keys to discover and manage existing nodes.',
} as const

export const MASTERNODE_LIST_COPY = {
  searchPlaceholder: 'Search by ProTxHash, service or address',
  filtersButton: 'Filters',
  statusFilterLabel: 'Status',
  typeFilterLabel: 'Type',
  clearFilters: 'Clear',
  clearAllFilters: 'Clear filters',
  clearSearchLabel: 'Clear search',
  noMatch: 'No masternodes match the current filters',
  regularEmptyTitle: 'No regular Masternodes added',
  sharedEmptyTitle: 'No shared Masternodes added',
  sharedEmptyDescription: 'Add unlimited amount of shared Masternodes to your wallet.',
  regularTypeLabel: 'Masternode',
  evoTypeLabel: 'EvoNode',
  allTypesLabel: 'All types',
  watchOnlyStakePercent: '0%',
  fullStakePercent: '100%',
  copyButtonClass: 'size-4! rounded-full! bg-dash-primary-dark-blue/6! hover:bg-dash-primary-dark-blue/12! dark:bg-white/8! dark:hover:bg-white/14!',
} as const

export const MASTERNODE_TYPE_FILTER_OPTIONS: ReadonlyArray<{ value: MasternodeTypeFilter; label: string }> = [
  { value: 'all', label: MASTERNODE_LIST_COPY.allTypesLabel },
  { value: REGULAR_MASTERNODE_TYPE, label: MASTERNODE_LIST_COPY.regularTypeLabel },
  { value: EVO_MASTERNODE_TYPE, label: MASTERNODE_LIST_COPY.evoTypeLabel },
]

export const MASTERNODE_TYPE_ICON_SIZES: Record<MasternodeTypeIconSize, { containerClass: string; iconSize: number }> = {
  sm: { containerClass: 'size-5 rounded-full', iconSize: 12 },
  row: { containerClass: 'size-8 rounded-full', iconSize: 15 },
  md: { containerClass: 'size-10 rounded-xl', iconSize: 20 },
  xl: { containerClass: 'size-16 rounded-full', iconSize: 26 },
}

export const MASTERNODE_ROW_REGULAR_ICON_SURFACE = 'bg-white! dark:bg-white/10!'

export const MASTERNODE_TYPE_ICON_TONES = {
  evo: 'bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint',
  regular: 'bg-dash-primary-dark-blue/5 text-dash-primary-dark-blue dark:bg-white/8 dark:text-white',
  unknown: 'bg-dash-primary-dark-blue/5 text-dash-primary-dark-blue/65 dark:bg-white/8 dark:text-white/65',
  active: 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue',
} as const

export const NODE_ROLE_PILL_TONE_CLASSES: Record<NodeRoleOrigin, string> = {
  wallet: 'border-dash-brand/25 bg-dash-brand/10 text-dash-brand dark:border-dash-mint/25 dark:bg-dash-mint/10 dark:text-dash-mint',
  imported: 'border-dash-brand/25 bg-dash-brand/10 text-dash-brand dark:border-dash-mint/25 dark:bg-dash-mint/10 dark:text-dash-mint',
  'watch-only': 'border-dash-orange/30 bg-dash-orange/12 text-amber-700 dark:border-dash-orange/30 dark:bg-dash-orange/15 dark:text-dash-orange',
  external: 'border-dash-primary-dark-blue/10 bg-dash-primary-dark-blue/[0.04] text-dash-primary-dark-blue/50 dark:border-white/10 dark:bg-white/[0.04] dark:text-white/45',
}

export const NODE_ROLE_DOT_TONE_CLASSES: Record<NodeRoleOrigin, string> = {
  wallet: 'bg-dash-brand dark:bg-dash-mint',
  imported: 'bg-dash-brand dark:bg-dash-mint',
  'watch-only': 'bg-amber-600 dark:bg-dash-orange',
  external: 'bg-current opacity-50',
}

export const MASTERNODE_CHAIN_BADGES: Record<string, TransactionKindBadge> = {
  [REGULAR_MASTERNODE_TYPE]: {
    text: TRANSACTION_KIND_BADGES.core.text,
    label: 'Dash Core Masternode',
    className: TRANSACTION_KIND_BADGES.core.className,
  },
  [EVO_MASTERNODE_TYPE]: {
    text: TRANSACTION_KIND_BADGES.platform.text,
    label: 'Dash Evonode (Core + Platform)',
    className: TRANSACTION_KIND_BADGES.platform.className,
  },
}

export const NODE_ROW_COPY = {
  menuTitle: 'Node',
  open: 'Open',
  copy: 'Copy ProTxHash',
} as const

export const NODE_PAYOUT_COPY = {
  lastPayoutLabel: 'Last payout',
  paidPrefix: 'Paid',
  neverPaid: 'Never paid',
  noPayoutsYet: 'No payouts yet',
} as const

export const NODE_POSE_PENALTY_PILL_CLASS = 'bg-[#f59e0b]/14 text-[#b45309] dark:bg-[#fbbf24]/15 dark:text-[#fcd34d]'

export const NODE_DETAIL_COPY = {
  typeTitle: 'Masternode',
  proTxHash: 'ProTxHash',
  type: 'Type',
  status: 'Status',
  service: 'Service',
  copyService: 'Copy service address',
  unassignedService: 'Unassigned',
  pendingIndex: 'Pending index',
  unavailable: '—',
  votingKey: 'Voting key',
  votingKeyStored: 'In this wallet',
  votingKeyImported: 'Imported key',
  votingKeyImportedWatchOnly: 'Imported key (watch-only)',
  votingKeyMissing: 'Outside this wallet',
  lastPaid: 'Last paid block',
  registeredHeight: 'Registered block',
  neverPaid: 'Never',
  payoutAddress: 'Payout address',
  sharedPayoutValue: 'Distributed per share',
  ownerAddress: 'Owner address',
  votingAddress: 'Voting address',
  operatorPublicKey: 'Operator public key',
  collateral: 'Collateral',
  collateralAddress: 'Collateral address',
  collateralOutpoint: 'Collateral outpoint',
  platformNodeId: 'Platform Node ID',
  platformPorts: 'Platform ports',
  pose: 'PoSe',
  heightPrefix: '#',
  unknownNode: 'This node hasn’t been discovered in this wallet',
  back: 'Back',
  sharedBadge: 'Shared',
  soloBadge: 'Solo',
  sharedRegistration: 'Shared collateral',
  soloRegistration: 'Solo collateral',
  updateRegistrar: 'Update registrar',
  updateService: 'Update service',
  revoke: 'Revoke',
  dissolve: 'Dissolve',
  ownerKeyRequired: 'Owner key is not derived by this wallet',
  operatorKeyRequired: 'Operator key is not held in this wallet',
  sharedUpdateRegistrarUnsupported: 'Registrar updates on a shared masternode require every share owner to sign',
  sharedRevokeUnsupported: 'Revoking a shared masternode is not supported from this wallet',
  walletKeyBadge: 'Wallet key',
  importedKeyBadge: 'Imported',
  importedWatchOnlyBadge: 'Imported (watch-only)',
  externalKeyBadge: 'External',
  pendingRegistrationPrimary: 'Owner · Operator · Voting',
  pendingRegistrationSecondary: 'Awaiting block confirmation',
  pendingRegistrationNoticeTitle: 'Registration transaction broadcast',
  pendingRegistrationNoticeDescription: 'This masternode is awaiting block confirmation and network list indexing. Derived key indices and registrar/operator actions unlock once confirmed on-chain.',
  pendingDissolutionSecondary: 'Awaiting dissolution confirmation',
  pendingDissolutionNoticeTitle: 'Dissolution transaction broadcast',
  pendingDissolutionNoticeDescription: 'Waiting for 1 block confirmation. This masternode will be removed from your list and shares refunded once confirmed on-chain.',
  viewDissolutionTx: 'View transaction',
  dissolvedNoticeTitle: 'Masternode dissolved',
  dissolvedNoticeDescription: 'This shared masternode was dissolved on-chain and is no longer active.',
  dissolvedDisabledReason: 'Masternode was dissolved on-chain',
} as const

export const NODE_DETAIL_ROW_CLASS = 'flex min-w-0 items-center gap-[.625rem]'
export const NODE_DETAIL_ICON_CLASS = 'dash-text-primary'

export const NODE_SHARES_FORMS = { one: 'share', other: 'shares' } as const

export const NODE_SHARES_COPY = {
  title: 'Collateral shares',
  yourStake: 'Your stake',
  totalCollateral: 'Total collateral',
  noOwnedShares: 'No shares held in this wallet',
  ofShares: 'of',
  sharedCollateral: 'Shared collateral',
  rpcSharesUnavailable: 'Individual share amounts and owner addresses load once indexed by the provider, or immediately via P2P registration indexing.',
  p2pSharesPending: 'Indexing the on-chain registration to load share owners and collateral amounts…',
} as const

export const MASTERNODE_KEY_ROLE_LABELS: Record<MasternodeKeyRole, string> = {
  owner: 'Owner',
  voting: 'Voting',
  operator: 'Operator',
}

export const NODE_MATCHED_FORMS = { one: 'node matched', other: 'nodes matched' } as const

export const MANAGE_KEYS_COPY = {
  title: 'Import masternode keys',
  description: 'Paste one or more owner, voting, or operator private keys. Each key format and role is detected automatically.',
  roleLabel: 'Import WIF key as',
  rpcOwnerNoticeTitle: 'Share-owner keys match in P2P mode',
  rpcOwnerNoticeDescription: 'In RPC mode, an imported share-owner key is saved to this wallet and matches its shared masternodes once switched to P2P.',
  privateKeyLabel: 'Private keys',
  privateKeyPlaceholder: 'Paste Dash WIF (Owner / Voting) or 64-hex BLS secret keys (Operator), one per line…',
  autoDetectHint: 'Supports multiple keys at once: Dash WIF (mainnet / testnet) and 64-character BLS secret keys (with or without masternodeblsprivkey=).',
  showKeys: 'Show',
  hideKeys: 'Hide',
  detectedBlsBadge: 'Operator · BLS secret key',
  detectedWifBadge: 'Dash WIF key',
  detectedPublicKeyLabel: 'Operator public key',
  detectedAddressLabel: 'Derived address',
  detectedOperatorDescription: 'Automatically recognized as an Operator BLS secret key.',
  detectedWifNoMatchDescription: 'Valid Dash WIF key. Choose whether to track it as an Owner or Voting key.',
  matchesRolePrefix: 'Matches',
  matchesNodeSeparator: 'on',
  alreadyImportedPrefix: 'Already imported as:',
  networkMismatchTemplate: 'This key belongs to {keyNetwork}, but this wallet is on {walletNetwork}.',
  invalidKeyFormat: 'Unrecognized private key. Paste a Dash WIF key or a 64-character hex BLS secret key.',
  importButton: 'Import matched keys',
  importMatchedSingleButton: 'Import matched (1) key',
  importMatchedPluralButton: 'Import matched ({count}) keys',
  importSingleKeyButton: 'Import (1) key',
  importPluralKeysButton: 'Import ({count}) keys',
  importRoleButton: 'Import {role} key',
  authorizeLabel: 'Authorize with wallet password',
  importing: 'Importing…',
  clear: 'Clear',
  close: 'Close',
  keyImportedNotice: 'Masternode key imported',
  multiImportedNoticeTemplate: 'Imported {count} masternode keys',
  keySavedForP2PNotice: 'Masternode key saved — switch to P2P to match shared masternode shares',
} as const

export const REMOVE_IMPORTED_KEYS_COPY = {
  triggerSingle: 'Remove imported key',
  triggerPlural: 'Remove imported keys',
  title: 'Remove imported keys',
  description: 'Removing an imported key deletes its stored secret from this wallet. If no other keys or collateral remain for this masternode, it will be removed from your list.',
  keysLabel: 'Imported keys on this masternode',
  selectAll: 'Select all',
  clear: 'Clear',
  cancel: 'Cancel',
  confirmSingle: 'Remove key',
  confirmPlural: 'Remove {count} keys',
  removing: 'Removing…',
} as const

export const UNMATCHED_IMPORTED_KEYS_COPY = {
  bannerSingle: '1 unmatched imported key',
  bannerPlural: '{count} unmatched imported keys',
  bannerDescription: 'Imported keys not carried by any masternode in the current network list. They may belong to a removed node or still await indexing.',
  bannerAction: 'Review keys',
  title: 'Unmatched imported keys',
  description: 'These imported keys do not match any masternode in the current network list. Removing a key deletes its stored secret from this wallet.',
  keysLabel: 'Unmatched keys in this wallet',
  watchOnlyBadge: 'Watch-only',
  rpcOwnerTitle: 'Some share-owner keys may need P2P indexing',
  rpcOwnerDescription: 'If the RPC provider has not indexed a shared masternode’s share table yet, its imported share-owner keys remain unmatched until indexed or switched to P2P.',
} as const

export const REGISTER_MASTERNODE_COPY = {
  title: 'Register masternode',
  description: 'Register a Regular masternode (1,000 DASH) or Evonode (4,000 DASH) with keys derived by this wallet.',
  typeLabel: 'Masternode type',
  regularOption: 'Regular · 1,000 DASH',
  evoOption: 'Evonode · 4,000 DASH',
  collateralLabel: 'Collateral UTXO',
  noCollateralUtxos: 'No unspent coin of the required collateral amount is available in this wallet.',
  confirmingBadge: 'Pending',
  confirmedBlockPrefix: 'Block #',
  confirmingCollateralTitle: 'Collateral transaction is still confirming',
  confirmingCollateralDescription: 'This collateral output is unconfirmed in the mempool. You can select it now, though Dash Core requires confirmation on-chain to accept ProRegTx.',
  payoutLabel: 'Payout address',
  payoutPlaceholder: 'Core address for block rewards',
  pickWalletAddress: 'Use wallet address',
  serviceLabel: 'Service address (optional)',
  servicePlaceholder: 'IPv4:port (leave empty to set later via service update)',
  operatorRewardLabel: 'Operator reward (%)',
  operatorRewardPlaceholder: '0 – 100 (e.g. 0 or 5.5)',
  platformNodeIdLabel: 'Platform Node ID',
  platformNodeIdPlaceholder: '40 hex characters (Tenderdash node ID)',
  platformP2PPortLabel: 'Platform P2P port',
  platformHttpPortLabel: 'Platform HTTP port',
  review: 'Review registration',
  confirm: 'Register masternode',
  pending: 'Broadcasting ProRegTx…',
  doneHeadline: 'Masternode registered',
  proTxHashLabel: 'ProTxHash',
  networkFee: 'Network fee',
  peersAcked: 'Peers acknowledged',
} as const

export const REGISTRAR_KEY_CHOICE_OPTIONS: SegmentOption<RegistrarKeyChoiceKind>[] = [
  { value: RegistrarKeyChoiceKind.Keep, label: 'Keep current' },
  { value: RegistrarKeyChoiceKind.Wallet, label: 'Use wallet key' },
  { value: RegistrarKeyChoiceKind.External, label: 'External' },
]

export const PAYOUT_CHOICE_OPTIONS: SegmentOption<PayoutChoiceKind>[] = [
  { value: PayoutChoiceKind.Keep, label: 'Keep current' },
  { value: PayoutChoiceKind.Custom, label: 'New address' },
]

export const UPDATE_REGISTRAR_COPY = {
  title: 'Update registrar (ProUpRegTx)',
  description: 'Signed with the masternode’s owner key. Updates payout address, operator key or voting key.',
  payoutSection: 'Payout address',
  payoutPlaceholder: 'New Core payout address',
  operatorSection: 'Operator key',
  operatorPlaceholder: '96-character hex BLS public key',
  operatorBanWarningTitle: 'Operator key change causes PoSe ban',
  operatorBanWarning: 'Assigning a new operator key PoSe-bans the masternode until the new operator broadcasts a ProUpServTx.',
  votingSection: 'Voting key',
  votingPlaceholder: 'External P2PKH voting address',
  customPublicKeyCheckbox: 'Custom public key',
  customAddressCheckbox: 'Custom address',
  walletOperatorKeyAutoDerived: 'Auto-derived wallet BLS key',
  walletVotingKeyAutoDerived: 'Auto-derived wallet DIP-9 key',
  review: 'Review update',
  confirm: 'Sign & broadcast',
  pending: 'Broadcasting ProUpRegTx…',
  doneHeadline: 'Registrar updated',
  txidLabel: 'Transaction ID',
} as const

export const UPDATE_SERVICE_COPY = {
  title: 'Update service (ProUpServTx)',
  description: 'Signed with the masternode’s operator BLS key. Restates the IP:port and platform endpoints.',
  serviceLabel: 'Service address (IPv4:port)',
  servicePlaceholder: 'e.g. 45.67.89.10:9999',
  operatorPayoutLabel: 'Operator payout address (optional)',
  operatorPayoutPlaceholder: 'Leave empty unless node has an operator reward',
  review: 'Review service update',
  confirm: 'Sign & broadcast',
  pending: 'Broadcasting ProUpServTx…',
  doneHeadline: 'Service updated',
  txidLabel: 'Transaction ID',
} as const

export const REVOCATION_REASON_OPTIONS: Array<{ value: RevocationReason; label: string }> = [
  { value: 'notSpecified', label: 'Not specified' },
  { value: 'termination', label: 'Termination of service' },
  { value: 'compromisedKeys', label: 'Compromised keys' },
  { value: 'changeOfKeys', label: 'Change of keys' },
]

export const REVOKE_MASTERNODE_COPY = {
  title: 'Revoke operator (ProUpRevTx)',
  description: 'Signed with the masternode’s operator key to terminate service.',
  warningTitle: 'Revoking PoSe-bans this masternode',
  warningDescription: 'This resets the service address and PoSe-bans the node. Only the owner can restore it with a registrar update (ProUpRegTx) assigning a new operator key.',
  reasonLabel: 'Revocation reason',
  review: 'Review revocation',
  confirm: 'Revoke masternode',
  pending: 'Broadcasting ProUpRevTx…',
  doneHeadline: 'Operator revoked',
  txidLabel: 'Transaction ID',
} as const
