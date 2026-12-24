import type { VerifyMessageOutcome } from '@renderer/api/types'

export interface ToolsPageProps {
  walletId: string
}

export interface SignVerifyTabProps {
  walletId: string
}

export type SignAddressRole = 'receiving' | 'change' | 'owner' | 'voting' | 'contact'

export interface SignAddressOption {
  address: string
  role: SignAddressRole
  label: string | null
  group: 'wallet' | 'masternode' | 'contact'
}

export interface SignResultState {
  ok: boolean
  text: string
}

export interface VerifyResultState {
  outcome: VerifyMessageOutcome
  valid: boolean
  recoveredAddress: string | null
  message: string
}

export interface SignAddressPickerProps {
  id: string
  value: string
  onChange: (value: string) => void
  options: SignAddressOption[]
  placeholder: string
  disabled?: boolean
}
