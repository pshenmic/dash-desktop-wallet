import type { ReactNode } from 'react'
import type {
  MasternodeRegistrationDto,
  MasternodeRegistrationPreviewDto,
  MasternodeRegistrationResult,
  Network,
  SelectableUtxo,
} from '@renderer/api/types'
import type { DropdownFieldOption } from './DropdownField'
import type { CollateralPrepCoinMode } from './MasternodeCollateralPrep'

export type MasternodeType = MasternodeRegistrationDto['type']

export type RegistrationKeySource = 'wallet' | 'external'
export type ResolvedRegistrationCollateralSource = 'auto' | 'prepare' | 'manual'
export type RegistrationCollateralSource = 'wallet' | ResolvedRegistrationCollateralSource
export type RegistrationFeeSource = 'auto' | 'address'
export type RegistrationServiceMode = 'now' | 'later'

export interface RegisterWizardDraft {
  type: MasternodeType
  collateralSource: RegistrationCollateralSource
  selectedCollateral: string
  manualTxid: string
  manualVout: string
  feeSourceMode: RegistrationFeeSource
  feeSourceAddress: string
  payoutMode: RegistrationKeySource
  payoutAddress: string
  ownerMode: RegistrationKeySource
  ownerAddress: string
  votingMode: RegistrationKeySource
  votingAddress: string
  operatorMode: RegistrationKeySource
  operatorPublicKey: string
  operatorRewardPercent: string
  operatorPayoutAddress: string
  serviceMode: RegistrationServiceMode
  serviceIp: string
  servicePort: string
  platformNodeId: string
  platformP2PPort: string
  platformHttpPort: string
}

export interface PersistedRegisterWizardState {
  active: boolean
  step: number
  draft: RegisterWizardDraft
  platformNodeIdMode: RegistrationKeySource
  derivedPlatformNodeId: string | null
  prepCoinMode: CollateralPrepCoinMode
  prepManualKeys: string[] | null
  preparedOutpoint: string | null
  preparedCoin: SelectableUtxo | null
  preparedAtRevision: number | null
}

export interface RegisterWizardProps {
  walletId: string
  onBack: () => void
  onOpenNode: (proTxHash: string) => void
}

export interface RegisterWizardStepMeta {
  id: string
  label: string
}

export interface MasternodeTypeCardMeta {
  type: MasternodeType
  title: string
  pillLabel: string
  amount: string
  collateralSublabel: string
  estimatedApy: string
  layerBadge: string
  votingWeight: string
  rewardsValue: string
  networkValue: string
  summary: string
  highlights: readonly string[]
}

export interface RegisterWizardValidation {
  step1Error: string | null
  step2Error: string | null
  step3Error: string | null
  dto: MasternodeRegistrationDto | null
  selectedCoin: SelectableUtxo | null
  manualOutpointMissingFromWallet: boolean
  autoNeedsCollateralCreation?: boolean
  autoCollateralShortfallDuffs?: bigint
}

export interface RegisterStepSharedProps {
  draft: RegisterWizardDraft
  updateDraft: (patch: Partial<RegisterWizardDraft>) => void
  validation: RegisterWizardValidation
  network: Network | null
  defaultPayoutAddress: string | null
  addressOptions: DropdownFieldOption[]
  badgeFor: (address: string) => string | undefined
  addressesLoading: boolean
  addressesError: string | null
  onRetryAddresses: () => void
}

export interface RegisterStepNodeTypeProps {
  draft: RegisterWizardDraft
  updateDraft: (patch: Partial<RegisterWizardDraft>) => void
}

export interface RegisterStepAddressesProps extends RegisterStepSharedProps {
  keyPreview: MasternodeRegistrationPreviewDto | null
  keyPreviewLoading: boolean
  keyPreviewError: string | null
  autoCollateralAddress?: string | null
}

export interface RegisterStepNetworkProps extends RegisterStepSharedProps {
  keyPreview: MasternodeRegistrationPreviewDto | null
  keyPreviewLoading: boolean
  keyPreviewError: string | null
  platformNodeIdMode: RegistrationKeySource
  derivedPlatformNodeId: string | null
  platformNodeIdLoading: boolean
  platformNodeIdError: string | null
  onPlatformNodeIdChange: (value: string) => void
  onUseWalletPlatformNodeId: () => void
}

export interface BuildKeyPreviewRegistrationInput {
  draft: RegisterWizardDraft
  selectedCoin: SelectableUtxo | null
  defaultPayoutAddress: string | null
  network: Network | null
  fallbackPayoutAddresses?: readonly string[]
}

export interface RegistrationBroadcastGateInput {
  selectedCoin: Pick<SelectableUtxo, 'height' | 'confirmations'> | null
  dto: MasternodeRegistrationDto | null
  preview: MasternodeRegistrationPreviewDto | null
  customFeeError: string | null
  previewLoading: boolean
  previewRefreshing: boolean
  previewError: string | null
  broadcastError: string | null
}

export interface RegistrationBroadcastGate {
  collateralConfirmed: boolean
  collateralConfirming: boolean
  manualCollateralUnverified: boolean
  collateralErrorWaiting: boolean
  awaitingCollateralConfirmation: boolean
  showAuthorizeCard: boolean
  showAuthorize: boolean
  canBroadcast: boolean
}

export interface RegisterAutoCollateralModalProps {
  open: boolean
  type: MasternodeType
  requiredDuffs: bigint
  targetAddress: string | null
  selectedCount: number
  selectedTotalDuffs: bigint
  feeDuffs: bigint | null
  feeEstimating: boolean
  feeError: string | null
  password: string
  passwordInvalid: boolean
  submitError: string | null
  busy: boolean
  onPasswordChange: (value: string) => void
  onSubmit: () => void
  onClose: () => void
}

export interface RegisterStepCollateralProps extends RegisterStepSharedProps {
  resolvedCollateralSource: ResolvedRegistrationCollateralSource
  activeCollateral: string
  utxosLoading: boolean
  utxosError: string | null
  preparedOutpoint: string | null
  prepareSection: ReactNode
  onRetryUtxos: () => void
  autoAuthorizeModal?: RegisterAutoCollateralModalProps | null
}

export interface CustomFeeProRegPreviewResult {
  preview: MasternodeRegistrationPreviewDto | null
  error: string | null
}

export type FeeSelectableUtxo = SelectableUtxo & { collateral?: boolean }

export interface RegisterStepReviewProps extends RegisterStepSharedProps {
  activeCollateral: string
  preview: MasternodeRegistrationPreviewDto | null
  keyPreview: MasternodeRegistrationPreviewDto | null
  previewLoading: boolean
  previewRefreshing?: boolean
  previewError: string | null
  customFeeError: string | null
  fundedFeeOptions: DropdownFieldOption[]
  onRetryPreview: () => void
  password: string
  onPasswordChange: (value: string) => void
  passwordInvalid: boolean
  broadcastError: string | null
  busy: boolean
  onSubmit: () => void
  autoCollateralAddress?: string | null
}

export interface RegisterWizardDoneProps {
  result: MasternodeRegistrationResult
  type: MasternodeType
  network: Network | null
  collateralAddress: string | null
  onViewNode: (proTxHash: string) => void
  onDone: () => void
}
