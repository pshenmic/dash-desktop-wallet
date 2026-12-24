import type { ImportedMasternodeKeyDto, MasternodeDto, MasternodeKeyRole, MasternodeRegistrarUpdateDto, Network } from '@renderer/api/types'
import type { AlertTone } from '@renderer/enums/AlertTone'
import type { MasternodesTab, MasternodeViewMode, NodeSegment, PayoutChoiceKind, RegistrarKeyChoiceKind } from '@renderer/enums/Masternodes'
import type { PendingShareKeyTarget } from './MasternodeKeyDetection'
import type { SegmentOption } from './SegmentedControl'

export interface MasternodeViewSwitchProps {
  value: MasternodeViewMode
  onChange: (next: MasternodeViewMode) => void
}

export type MasternodeTypeFilter = 'all' | 'Regular' | 'Evo'

export interface ServiceDisplayParts {
  host: string
  port: string | null
  assigned: boolean
}

export interface NodeStakeDisplay {
  percentLabel: string
  amountLabel: string
  ratio: number
  isStake: boolean
}

export interface MasternodeFilterSectionProps<T extends string> {
  label: string
  options: SegmentOption<T>[]
  selected: T
  onSelect: (value: T) => void
}

export interface MasternodesFilterProps {
  nodes: MasternodeDto[]
  query: string
  segment: NodeSegment
  typeFilter: MasternodeTypeFilter
  onSegmentChange: (segment: NodeSegment) => void
  onTypeFilterChange: (type: MasternodeTypeFilter) => void
  onClear: () => void
}

export interface MasternodesEmptyStateProps {
  tab: MasternodesTab
  description: string
  onImport: () => void
  onPrimaryAction: () => void
}

export type NodeRoleOrigin = 'wallet' | 'imported' | 'watch-only' | 'external'

export interface NodeRolePill {
  role: MasternodeKeyRole
  label: string
  origin: NodeRoleOrigin
  originLabel: string
  inWallet: boolean
  canSign: boolean
}

export interface NodeCardProps {
  node: MasternodeDto
  labelsByAddress?: ReadonlyMap<string, string>
  walletAddresses?: ReadonlySet<string>
  rewardCredits?: bigint
  now: number
  onOpen: (proTxHash: string) => void
}

export interface KeyImportNotice {
  tone: AlertTone
  message: string
}

export interface MasternodesNavigationState {
  fromList: boolean
}

export type MasternodeTypeIconSize = 'sm' | 'row' | 'md' | 'xl'

export interface MasternodeTypeIconProps {
  type: string
  size?: MasternodeTypeIconSize
  active?: boolean
  className?: string
}

export interface NodeTableRowProps {
  node: MasternodeDto
  labelsByAddress?: ReadonlyMap<string, string>
  walletAddresses?: ReadonlySet<string>
  rewardCredits?: bigint
  now: number
  onOpen: (proTxHash: string) => void
}

export interface NodeSharesCardProps {
  node: MasternodeDto
  walletAddresses?: ReadonlySet<string>
}

export interface ManageMasternodeKeysModalProps {
  walletId: string
  open: boolean
  onClose: () => void
  pendingShares?: readonly PendingShareKeyTarget[]
  fromSharedWizard?: boolean
}

export interface AddMasternodeModalProps {
  open: boolean
  onClose: () => void
  onSelectRegister: () => void
  onSelectImport: () => void
}

export interface RemoveImportedKeysModalProps {
  walletId: string
  node: MasternodeDto
  matchedKeys: ImportedMasternodeKeyDto[]
  open: boolean
  onClose: () => void
  onNodeRemoved: () => void
}

export interface UnmatchedImportedKeysModalProps {
  walletId: string
  unmatchedKeys: ImportedMasternodeKeyDto[]
  open: boolean
  onClose: () => void
}

export interface MasternodeFieldInputProps {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  maxLength?: number
  invalid?: boolean
  tabular?: boolean
  disabled?: boolean
  suffix?: string
}

export interface MasternodeShareSummary {
  totalDuffs: bigint
  ownedDuffs: bigint
  ownedCount: number
  totalCount: number
  ownedRatio: number
}

export interface NodeAccessDisplay {
  primary: string
  secondary: string
}

export interface UpdateRegistrarModalProps {
  walletId: string
  node: MasternodeDto
  open: boolean
  onClose: () => void
}

export interface UpdateServiceModalProps {
  walletId: string
  node: MasternodeDto
  open: boolean
  onClose: () => void
}

export interface RevokeMasternodeModalProps {
  walletId: string
  node: MasternodeDto
  open: boolean
  onClose: () => void
}

export interface RegisterMasternodeFormInput {
  type: 'Regular' | 'Evo'
  collateralOutpoint: string
  payoutAddress: string
  ownerAddress?: string | null
  votingAddress?: string | null
  operatorPublicKey?: string | null
  serviceAddress: string
  operatorRewardPercent: string
  platformNodeId: string
  platformP2PPort: string
  platformHttpPort: string
  network: Network | null
}

export interface UpdateRegistrarFormInput {
  payoutChoice: PayoutChoiceKind
  payoutAddress: string
  currentPayeeAddress: string | null
  operatorChoice: RegistrarKeyChoiceKind
  operatorPublicKey: string
  votingChoice: RegistrarKeyChoiceKind
  votingAddress: string
}

export interface ResolveRegistrarUpdateInput {
  payoutAddress: string
  currentPayeeAddress: string | null
  customOperatorKey: boolean
  currentOperatorIsWalletKey?: boolean
  operatorPublicKey: string
  currentOperatorPublicKey: string
  customVotingAddress: boolean
  currentVotingIsWalletKey?: boolean
  votingAddress: string
  currentVotingAddress: string
  ownerAddress: string | null
  collateralAddress: string | null
  network: Network | null
}

export interface ResolvedRegistrarUpdateDraft {
  dto: MasternodeRegistrarUpdateDto | null
  error: string | null
  payoutChoice: PayoutChoiceKind
  operatorChoice: RegistrarKeyChoiceKind
  votingChoice: RegistrarKeyChoiceKind
}

export interface UpdateServiceFormInput {
  type: string
  serviceAddress: string
  operatorPayoutAddress: string
  platformNodeId: string
  platformP2PPort: string
  platformHttpPort: string
  network: Network | null
}

export type NodeDetailCollateralKind = 'address' | 'shared' | 'outpoint' | 'pending'

export interface NodeDetailCollateralDisplay {
  kind: NodeDetailCollateralKind
  primary: string
  outpoint: string | null
}
