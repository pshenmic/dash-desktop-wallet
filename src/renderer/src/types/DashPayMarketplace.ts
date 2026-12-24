import type { MarketplaceNameDto, MarketplaceView } from '@renderer/api/types'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'
import type { UsernameRowModel } from '@renderer/types/Dpns'

export interface MarketplaceTabProps {
  walletId: string
  activeIdentity: IdentityApiDto | null
  identities: IdentityApiDto[]
  now: number
}

export interface MarketplaceDetailModalProps {
  open: boolean
  onClose: () => void
  walletId: string
  item: MarketplaceNameDto | null
  activeIdentity: IdentityApiDto | null
  identities: IdentityApiDto[]
  onUpdated: (updated: MarketplaceNameDto) => void
}

export interface SellUsernameModalProps {
  open: boolean
  onClose: () => void
  walletId: string
  identities: IdentityApiDto[]
  activeIdentity: IdentityApiDto | null
  ownedNames: MarketplaceOwnedCandidate[]
  preselected?: MarketplaceOwnedCandidate | null
  onUpdated: (updated: MarketplaceNameDto) => void
}

export interface TransferUsernameModalProps {
  open: boolean
  onClose: () => void
  walletId: string
  ownerIdentity: IdentityApiDto
  identities: IdentityApiDto[]
  documentId: string
  fullName: string
  onUpdated: (updated: MarketplaceNameDto) => void
}

export interface MarketplaceOwnedCandidate {
  documentId: string
  label: string
  normalizedLabel: string
  fullName: string
  ownerId: string
  priceCredits: bigint | null
}

export interface MarketplaceCardProps {
  item: MarketplaceNameDto
  isOwned: boolean
  onSelect: (item: MarketplaceNameDto) => void
}

export interface MarketplaceRowActionProps {
  row: UsernameRowModel
  onSell: (row: UsernameRowModel) => void
  onTransfer: (row: UsernameRowModel) => void
}

export interface MarketplacePriceParseResult {
  credits: bigint | null
  error: string | null
}

export interface MarketplaceListState {
  items: MarketplaceNameDto[]
  view: MarketplaceView
}
