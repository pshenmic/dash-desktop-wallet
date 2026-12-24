import type {
  AppConnectGrantDto,
  AppConnectInspectionDto,
  DashPayProfileDto,
  TipAddressesDto,
} from '@renderer/api/types'

export interface EditProfileModalProps {
  open: boolean
  walletId: string
  identifier: string
  profile: DashPayProfileDto | null
  onClose: () => void
  onSaved: (next: DashPayProfileDto) => void
}

export interface AppConnectModalProps {
  open: boolean
  walletId: string
  identifier: string
  uri: string
  inspection: AppConnectInspectionDto
  onClose: () => void
  onApproved: (grant: AppConnectGrantDto) => void
}

export interface AppSignModalProps {
  open: boolean
  inspection: AppConnectInspectionDto
  onClose: () => void
}

export interface ConnectedAppsTabProps {
  walletId: string
  identifier: string
}

export interface ClaimInvitationModalProps {
  open: boolean
  walletId: string
  onClose: () => void
}

export interface TipAddressesCardProps {
  walletId: string
  identifier: string
  tipAddresses: TipAddressesDto | null
  onUpdated: (next: TipAddressesDto) => void
}

export interface ShareUsernameModalProps {
  open: boolean
  identifier: string
  username: string | null
  onClose: () => void
}
