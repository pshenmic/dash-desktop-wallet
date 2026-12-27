import type { ReactNode } from 'react'
import type { MasternodeIdentityRole, Network } from '@renderer/api/types'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'
import type { FiatHintFormatter } from '@renderer/types/AmountInput'

export interface MasternodeIdentityBinding {
  proTxHash: string
  role: MasternodeIdentityRole
}

export interface MasternodeIdentityView {
  identity: IdentityApiDto
  bindings: MasternodeIdentityBinding[]
}

export interface IdentitiesSearchState {
  query: string
  setQuery: (query: string) => void
}

export interface IdentityRowProps {
  identity: IdentityApiDto
  votingNames: string[]
  badges?: ReactNode
  readOnly?: boolean
  onOpen: (identifier: string) => void
}

export interface IdentityVotingNameProps {
  name: string
  extraNames?: number
  onOpen?: () => void
}

export interface IdentityDetailProps {
  walletId: string
  identifier: string
}

export interface WithdrawMasternodeIdentityModalProps {
  walletId: string
  identity: IdentityApiDto
  open: boolean
  onClose: () => void
}

export interface MasternodeWithdrawalValidationInput {
  toAddress: string
  amountText: string
  balanceCredits: bigint
  feeCredits: bigint | null
  feeLoading: boolean
  feeErr: string | null
  network: Network | null
  minCredits?: bigint
  fiatHint?: FiatHintFormatter | null
}

export interface MasternodeWithdrawalValidation {
  trimmedTo: string
  destinationValid: boolean
  amountDuffs: bigint
  amountCredits: bigint
  maxWithdrawableCredits: bigint
  maxWithdrawableDuffs: bigint
  totalDebitCredits: bigint
  addressError: string | null
  amountError: string | null
  canContinue: boolean
}
