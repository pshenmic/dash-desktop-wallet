import type {
  WalletConnectPendingRequestDto,
  WalletConnectProposalDto,
  WalletConnectSessionDto,
  WalletConnectVerifyStatus,
} from '@renderer/api/types'

export interface WalletConnectIdentityOption {
  identifier: string
  username: string | null
}

export interface WalletConnectPageProps {
  walletId: string
}

export interface WalletConnectSetupCardProps {
  enabled: boolean
  hasProjectId: boolean
  projectIdSource: 'preference' | 'env' | 'none'
  projectIdPreview: string | null
  saving: boolean
  error: string | null
  onSave: (enabled: boolean, projectId: string | null) => Promise<void>
}

export interface WalletConnectProposalModalProps {
  open: boolean
  proposal: WalletConnectProposalDto
  identities: WalletConnectIdentityOption[]
  busy: 'approve' | 'reject' | null
  error: string | null
  onApprove: (selectedIdentityIds: string[]) => void
  onReject: () => void
  onClose: () => void
}

export interface WalletConnectAppConnectModalProps {
  open: boolean
  walletId: string
  request: WalletConnectPendingRequestDto
  identities: WalletConnectIdentityOption[]
  onClose: () => void
  onCompleted: () => void
}

export interface WalletConnectSessionRowProps {
  session: WalletConnectSessionDto
  disconnecting: boolean
  onDisconnect: (topic: string) => void
}

export type VerifyBadgeMeta = {
  label: string
  variant: 'default' | 'warning' | 'error' | 'muted'
  status: WalletConnectVerifyStatus
}
