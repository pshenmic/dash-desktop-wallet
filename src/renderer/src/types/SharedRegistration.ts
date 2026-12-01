import type {
  MasternodeKeyRole,
  Network,
  SelectableUtxo,
  SharedRegistrationConsentResultDto,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationFundingResultDto,
  SharedRegistrationSignatureDto,
  WalletAddressDto,
} from '@renderer/api/types'
import type { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type { DropdownFieldOption } from './DropdownField'
import type { NodesTabProps } from './MasternodeScreens'
import type { ReceiveRequestDto } from './ReceiveRequest'

export interface SharedTabProps extends NodesTabProps {
  onContinueSigning: (stage: SharedRegistrationStage) => void
}

export interface AddSharedMasternodeModalProps {
  open: boolean
  onClose: () => void
  onSelectParticipate: () => void
  onSelectSign: () => void
  onSelectImport: () => void
}

export interface ParticipateSharedWizardProps {
  walletId: string
  requestedStage?: SharedRegistrationStage | null
  onBack: () => void
}

export interface SharedStageEligibility {
  canSign: boolean
  reason: string | null
  initialStage?: SharedRegistrationStage
}

export interface ParsedSharedRegistrationInspection {
  nodeType: 'Regular' | 'Evo'
  serviceAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  shareConsentValid: boolean[]
  consentedShareCount: number
  allSharesConsented: boolean
  signedInputIndices: number[]
}

export interface SharedWalletOwnership {
  walletAddressSet: Set<string>
  walletOwnedShareIndices: number[]
  untrackedWalletOwnerAddresses: string[]
}

export type PendingSharedRegistrationStage = 'consent_signed' | 'funding_signed'

export interface PendingSharedRegistrationShare {
  ownerAddress: string
  amountDuffs: bigint
}

export interface PendingSharedRegistrationEntry {
  consentHash: string
  nodeType: 'Regular' | 'Evo'
  serviceAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  collateralDuffs: bigint
  ownedDuffs: bigint
  ownedShareIndices: number[]
  shares: PendingSharedRegistrationShare[]
  stage: PendingSharedRegistrationStage
  signedInputs: number[]
  consentSignatures?: SharedRegistrationSignatureDto[]
  signedFundingHex?: string | null
  createdAt: number
  updatedAt: number
}

export interface SerializedPendingSharedRegistrationEntry {
  consentHash: string
  nodeType: 'Regular' | 'Evo'
  serviceAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  collateralDuffs: string
  ownedDuffs: string
  ownedShareIndices: number[]
  shares: Array<{ ownerAddress: string; amountDuffs: string }>
  stage: PendingSharedRegistrationStage
  signedInputs: number[]
  consentSignatures?: SharedRegistrationSignatureDto[]
  signedFundingHex?: string | null
  createdAt: number
  updatedAt: number
}

export interface PendingPreRegistrationKeyEntry {
  role: MasternodeKeyRole
  publicKey: string
  createdAt: number
}

export type PoolAddressAllocationMode = 'separate' | 'single'
export type SharedFundingMode = 'existing' | 'create'
export type SharedCreateFundMode = 'external' | 'consolidate'
export type SharedKeyMode = 'wallet' | 'external'
export type SharedCoinSelectionMode = 'auto' | 'manual'
export type PoolRoleSlot = 'funding' | 'owner' | 'reward' | 'refund'

export interface PoolPreparedAddresses {
  funding: string | null
  owner: string | null
  reward: string | null
  refund: string | null
}

export interface SharedWizardDraft {
  fundingMode: SharedFundingMode
  createMode: SharedCreateFundMode
  selectedOutpoint: string
  depositAddress: string
  depositLabel: string
  stakeAmountDash: string
  coinSelectionMode: SharedCoinSelectionMode
  manualCoinKeys: string[]
  addressLayout: PoolAddressAllocationMode
  pinnedWalletAddresses: PoolPreparedAddresses
  ownerMode: SharedKeyMode
  customOwnerAddress: string
  rewardMode: SharedKeyMode
  customRewardAddress: string
  refundMode: SharedKeyMode
  customRefundAddress: string
  consentTxHex: string
  fundingTxHex: string
  skippedSteps: number[]
}

export interface PersistedSharedWizardState {
  active: boolean
  step: number
  draft: SharedWizardDraft
}

export interface SharedWizardStepMeta {
  id: string
  label: string
}

export interface PendingSharedRegistrationCardProps {
  entry: PendingSharedRegistrationEntry
  labelsByAddress?: ReadonlyMap<string, string>
  walletAddresses?: ReadonlySet<string>
  onContinueSigning: (stage: SharedRegistrationStage) => void
  onDismiss: (consentHash: string) => void
}

export type PoolUtxoCandidate = SelectableUtxo & { collateral?: boolean }

export interface SharedPoolUtxoOption {
  utxo: PoolUtxoCandidate
  outpoint: string
}

export interface SharedStepPrepareWalletProps {
  walletId: string
  network: Network | null
  draft: SharedWizardDraft
  updateDraft: (patch: Partial<SharedWizardDraft>) => void
  utxos: PoolUtxoCandidate[]
  utxosLoading: boolean
  utxosError: string | null
  onRetryUtxos: () => void
  receiving: WalletAddressDto[]
  requests: ReceiveRequestDto[]
  claimedAddresses: ReadonlySet<string>
  labelsByAddress: ReadonlyMap<string, string>
  badgeFor: (address: string) => string | undefined
  addressesLoading: boolean
  addressesError: string | null
  onRetryAddresses: () => void
  onSkipToSign: () => void
  onPreparedOutpoint: (outpoint: string) => void
}

export interface SharedStepAddressesProps {
  walletId: string
  network: Network | null
  draft: SharedWizardDraft
  updateDraft: (patch: Partial<SharedWizardDraft>) => void
  selectedCoin: PoolUtxoCandidate | null
  receiving: WalletAddressDto[]
  requests: ReceiveRequestDto[]
  claimedAddresses: ReadonlySet<string>
  addressOptions: DropdownFieldOption[]
  badgeFor: (address: string) => string | undefined
  addressesLoading: boolean
  addressesError: string | null
  onRetryAddresses: () => void
}

export interface SharedPreviewViewState {
  normalizedHex: string
  plausibleHex: boolean
  preview: SharedRegistrationFundingPreviewDto | null
  previewLoading: boolean
  previewError: string | null
  inspection: ParsedSharedRegistrationInspection | null
  ownership: SharedWalletOwnership
  eligibility: SharedStageEligibility
}

export interface SharedStepConsentProps {
  draft: SharedWizardDraft
  updateDraft: (patch: Partial<SharedWizardDraft>) => void
  state: SharedPreviewViewState
  consentResult: SharedRegistrationConsentResultDto | null
  alreadyConsentedInHex: boolean
  password: string
  onPasswordChange: (value: string) => void
  passwordInvalid: boolean
  signError: string | null
  signing: boolean
  canSignConsent: boolean
  onSignConsent: () => void
  onSwitchToFunding: () => void
  onOpenKeys: () => void
}

export interface SharedStepFundingProps {
  draft: SharedWizardDraft
  updateDraft: (patch: Partial<SharedWizardDraft>) => void
  state: SharedPreviewViewState
  autoSwitchedNotice: boolean
  password: string
  onPasswordChange: (value: string) => void
  passwordInvalid: boolean
  signError: string | null
  signing: boolean
  onSubmit: () => void
  onSwitchToConsent: () => void
  onOpenKeys: () => void
}

export interface SharedWizardDoneProps {
  result: SharedRegistrationFundingResultDto
  inspection: ParsedSharedRegistrationInspection | null
  onDone: () => void
}
