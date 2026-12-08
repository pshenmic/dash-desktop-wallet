import type { ReactNode } from 'react'
import type {
  MasternodeRegistrationDto,
  MasternodeRegistrationPreviewDto,
  MasternodeRegistrationResult,
  Network,
  SelectableUtxo,
} from '@renderer/api/types'
import type { DropdownFieldOption } from './DropdownField'

export type MasternodeType = MasternodeRegistrationDto['type']

export type RegistrationKeySource = 'wallet' | 'external'
export type ResolvedRegistrationCollateralSource = 'prepare' | 'manual'
export type RegistrationCollateralSource = 'auto' | 'wallet' | ResolvedRegistrationCollateralSource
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
  amount: string
  estimatedApy: string
  layerBadge: string
  votingWeight: string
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
}

export interface RegisterStepNetworkProps extends RegisterStepSharedProps {
  derivedPlatformNodeId?: string | null
  platformNodeIdLoading?: boolean
  onPlatformNodeIdChange?: (value: string) => void
  onUseWalletPlatformNodeId?: () => void
}

export interface BuildKeyPreviewRegistrationInput {
  draft: RegisterWizardDraft
  selectedCoin: SelectableUtxo | null
  defaultPayoutAddress: string | null
  network: Network | null
  fallbackPayoutAddresses?: readonly string[]
  preferWalletPlatformNodeId?: boolean
}

export interface RegisterStepCollateralProps extends RegisterStepSharedProps {
  resolvedCollateralSource: ResolvedRegistrationCollateralSource
  activeCollateral: string
  utxosLoading: boolean
  utxosError: string | null
  preparedOutpoint: string | null
  prepareSection: ReactNode
  onRetryUtxos: () => void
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
  canBroadcast: boolean
  onSubmit: () => void
}

export interface RegisterWizardDoneProps {
  result: MasternodeRegistrationResult
  type: MasternodeType
  network: Network | null
  collateralAddress: string | null
  onViewNode: (proTxHash: string) => void
  onDone: () => void
}
