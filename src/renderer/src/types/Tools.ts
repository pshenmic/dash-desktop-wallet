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

export interface InformationTabProps {
  walletId: string
}

export interface PeersTabProps {
  walletId: string
}

export interface RepairTabProps {
  walletId: string
}

export interface AddressBookTabProps {
  walletId: string
}

export type PeerSortKey =
  | 'address'
  | 'direction'
  | 'userAgent'
  | 'protocolVersion'
  | 'startHeight'
  | 'pingMs'
  | 'connectedSince'
  | 'bytesSent'
  | 'bytesRecv'

export type SortDirection = 'asc' | 'desc'

export type RescanMode = 'birth' | 'date' | 'height' | 'genesis'

export type RepairConfirmKind = 'dropUnconfirmed' | 'abandonTx' | 'resetSync' | null

export interface RepairOutcome {
  ok: boolean
  text: string
}
