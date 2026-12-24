import type {
  GiftCardBarcodeFormat,
  GiftCardCatalogItemDto,
  GiftCardOrderDto,
  GiftCardProviderId,
  GiftCardProviderStatusDto,
} from '@renderer/api/types'

export interface GiftCardsTabProps {
  walletId: string
}

export interface ProviderSetupCardProps {
  providers: GiftCardProviderStatusDto[]
  busyProvider: GiftCardProviderId | null
  onToggle: (provider: GiftCardProviderId, enabled: boolean) => void
  onSignIn: (provider: GiftCardProviderStatusDto) => void
  onSignOut: (provider: GiftCardProviderId) => void
}

export interface ProviderAuthModalProps {
  walletId: string
  provider: GiftCardProviderStatusDto | null
  onClose: () => void
  onAuthenticated: () => void
}

export interface GiftCardMerchantCardProps {
  merchant: GiftCardCatalogItemDto
  isFavorite: boolean
  onToggleFavorite: (key: string) => void
  onSelect: (merchant: GiftCardCatalogItemDto) => void
}

export interface GiftCardCheckoutModalProps {
  walletId: string
  merchant: GiftCardCatalogItemDto | null
  providers: GiftCardProviderStatusDto[]
  onClose: () => void
  onOrderCreated: (order: GiftCardOrderDto) => void
  onRequireSignIn: (provider: GiftCardProviderStatusDto) => void
}

export interface GiftCardRedeemModalProps {
  walletId: string
  order: GiftCardOrderDto | null
  onClose: () => void
  onUpdated: (order: GiftCardOrderDto) => void
}

export interface LinearBarcodeSvgProps {
  format: GiftCardBarcodeFormat
  content: string
  height?: number
}
