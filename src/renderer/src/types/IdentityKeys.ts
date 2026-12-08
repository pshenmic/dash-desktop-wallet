import type { IdentityKeyBoundsDto, IdentityKeyDto, IdentityKeyRequestDto } from '@renderer/api/types'
import type { IdentityKeyAction, IdentityKeyPurpose, IdentityKeySecurityLevel, IdentityKeyVariant, KeyBudgetUnit } from '@renderer/enums/IdentityKeys'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'

export interface IdentityKeyVariantDefinition {
  variant: IdentityKeyVariant
  purpose: IdentityKeyPurpose
  securityLevel: IdentityKeySecurityLevel
  dashPayBound: boolean
  canBind: boolean
  canLimit: boolean
  caption: string | null
}

export interface KeySelectionCheck {
  count: number
  atLimit: boolean
  overLimit: boolean
  empty: boolean
}

export interface KeyBoundsLabel {
  text: string
  isDashPay: boolean
}

export interface KeyTableRowProps {
  identityKey: IdentityKeyDto
  now: number
  readOnly?: boolean
  onAction: (identityKey: IdentityKeyDto, action: IdentityKeyAction) => void
}

export interface IdentityKeysSectionProps {
  walletId: string
  identity: IdentityApiDto
  readOnly?: boolean
}

export interface IdentityKeyUpdateCopy {
  action: string
  title: string
  submit: string
  pending: string
  done: string
  warningTitle: string
  warning: string
}

export interface IdentityKeyNotice {
  title: string
  description: string
}

export interface PendingKeyAction {
  identityKey: IdentityKeyDto
  action: IdentityKeyAction
}

export interface UpdateKeyModalProps {
  walletId: string
  identity: IdentityApiDto
  pending: PendingKeyAction | null
  onClose: () => void
}

export interface PrivateKeysModalProps {
  open: boolean
  onClose: () => void
  walletId: string
  identity: IdentityApiDto
}

export interface KeyUpdateResult {
  stHash: string
}

export interface KeyVariantGroup {
  dashPayBound: boolean
  label: string
  definitions: IdentityKeyVariantDefinition[]
}

export interface KeyContractBoundsDraft {
  contractId: string
  documentType: string
}

export type KeyBoundsDraftMap = Partial<Record<IdentityKeyVariant, KeyContractBoundsDraft>>

export interface KeyContractBoundsValidation {
  bounds: IdentityKeyBoundsDto | null
  contractIdError: string | null
  documentTypeError: string | null
  valid: boolean
}

export interface KeyVariantCaption {
  text: string | null
  mono: boolean
}

export interface IdentityKeyLimits {
  totalBudget: bigint | null
  expiresAt: number | null
}

export interface KeyLimitsDraft {
  totalBudget: string
  budgetUnit: KeyBudgetUnit
  expiresAt: string
}

export type KeyLimitsDraftMap = Partial<Record<IdentityKeyVariant, KeyLimitsDraft>>

export interface KeyLimitsValidation {
  limits: IdentityKeyLimits | null
  totalBudgetError: string | null
  expiresAtError: string | null
  valid: boolean
}

export interface KeyLimitsPreset {
  label: string
  durationMs: number
}

export interface KeyBoundsFieldsProps {
  variantLabel: string
  draft: KeyContractBoundsDraft
  validation: KeyContractBoundsValidation
  onChange: (patch: Partial<KeyContractBoundsDraft>) => void
}

export interface KeyLimitsFieldsProps {
  variantLabel: string
  draft: KeyLimitsDraft
  validation: KeyLimitsValidation
  onChange: (patch: Partial<KeyLimitsDraft>) => void
  onSelectExpiryPreset: (durationMs: number) => void
  onToggleBudgetUnit: () => void
}

export interface KeyVariantListProps {
  existing: IdentityKeyDto[]
  selected: IdentityKeyVariant[]
  recommended: IdentityKeyVariant[]
  boundsDrafts: KeyBoundsDraftMap
  limitsDrafts: KeyLimitsDraftMap
  now: number
  check: KeySelectionCheck
  onToggle: (variant: IdentityKeyVariant, checked: boolean) => void
  onChangeBounds: (variant: IdentityKeyVariant, patch: Partial<KeyContractBoundsDraft>) => void
  onChangeLimits: (variant: IdentityKeyVariant, patch: Partial<KeyLimitsDraft>) => void
  onSelectExpiryPreset: (variant: IdentityKeyVariant, durationMs: number) => void
  onToggleBudgetUnit: (variant: IdentityKeyVariant) => void
}

export interface AddKeysConfirmStepProps {
  identity: IdentityApiDto
  requests: IdentityKeyRequestDto[]
  feeCredits: bigint | null
}

export interface AddKeysWizardProps {
  walletId: string
  identity: IdentityApiDto
  identities: IdentityApiDto[]
  identitiesLoading: boolean
  identitiesError: string | null
  onSelectIdentity: (identifier: string) => void
  onRetryIdentities: () => void
  onDone: () => void
}

export interface AddKeysProps {
  walletId: string
  identifier: string
}

export interface KeysAddedResult {
  stHash: string
  count: number
}
