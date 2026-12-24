import type { DexAssetDto, DexDirection, DexOrderDto, DexQuoteDto } from '@renderer/api/types'

export interface ExplorePageProps {
  walletId: string
}

export interface SwapTabProps {
  walletId: string
}

export interface AssetIconProps {
  symbol: string
  chain: string
  size?: 'sm' | 'md' | 'lg'
  showChain?: boolean
}

export interface AssetPickerModalProps {
  open: boolean
  assets: DexAssetDto[]
  selectedId: string | null
  direction: DexDirection
  onSelect: (asset: DexAssetDto) => void
  onClose: () => void
}

export interface SellConfirmModalProps {
  open: boolean
  quote: DexQuoteDto
  asset: DexAssetDto
  destinationAddress: string
  submitting: boolean
  error: string | null
  onConfirm: (password: string) => void
  onClose: () => void
}

export interface BuyDepositModalProps {
  open: boolean
  order: DexOrderDto
  refreshing: boolean
  onRefresh: () => void
  onClose: () => void
}

export interface SwapOrderDetailModalProps {
  open: boolean
  order: DexOrderDto
  refreshing: boolean
  onRefresh: () => void
  onClose: () => void
}

export interface SwapOrdersCardProps {
  orders: DexOrderDto[]
  loading: boolean
  refreshingId: string | null
  refreshingAll: boolean
  onSelectOrder: (order: DexOrderDto) => void
  onRefreshOrder: (orderId: string) => void
  onRefreshAll: () => void
}
