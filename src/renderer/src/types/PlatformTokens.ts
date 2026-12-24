import type { PlatformTokenBalance, PlatformTokenInfo } from '@renderer/api/types'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'

export interface TokensTabProps {
  walletId: string
  identities: IdentityApiDto[]
}

export interface IdentityTokensSectionProps {
  walletId: string
  identityId: string
}

export interface AddTokenModalProps {
  open: boolean
  walletId: string
  existingTokenIds: string[]
  addedCount: number
  onClose: () => void
  onAdded: (token: PlatformTokenInfo) => void
}

export interface TokenDetailModalProps {
  open: boolean
  walletId: string
  identityId: string | null
  row: PlatformTokenBalance | null
  onClose: () => void
  onSend: (row: PlatformTokenBalance) => void
  onRemoved: (tokenId: string) => void
}

export interface SendTokenModalProps {
  open: boolean
  walletId: string
  identityId: string
  row: PlatformTokenBalance | null
  onClose: () => void
  onSent: () => void
}
