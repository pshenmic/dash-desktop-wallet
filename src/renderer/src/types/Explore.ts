import type {
  DexAssetDto,
  DexDirection,
  DexOrderDto,
  DexQuoteDto,
  ExploreCoord,
  ExploreStatusDto,
  MerchantSummaryDto,
} from '@renderer/api/types'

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
export interface DirectoryGateCardProps {
  status: ExploreStatusDto | null
  syncing: boolean
  onEnableAndSync: () => void
  onSync: () => void
  onRemoveData: () => void
}

export interface MerchantDetailModalProps {
  merchant: MerchantSummaryDto | null
  at: ExploreCoord | null
  onClose: () => void
}

export interface PlaceMapPoint {
  id: string
  coord: ExploreCoord
  label: string
  badge?: string
}

export interface PlaceMapProps {
  points: readonly PlaceMapPoint[]
  center: ExploreCoord
  zoom: number
  selectedId: string | null
  onSelect: (id: string) => void
  onViewChange: (center: ExploreCoord, zoom: number, bounds: { south: number; north: number; west: number; east: number }) => void
}

export interface BuyDashTabProps {
  walletId: string
  onFindAtms: () => void
  onOpenSwap: () => void
}

export interface AtmsTabProps {
  status: ExploreStatusDto | null
  syncing: boolean
  onEnableAndSync: () => void
  onSync: () => void
  onRemoveData: () => void
}

export interface MerchantsTabProps {
  status: ExploreStatusDto | null
  syncing: boolean
  onEnableAndSync: () => void
  onSync: () => void
  onRemoveData: () => void
}

export interface ScreenPoint {
  id: string
  x: number
  y: number
}

export interface PinGroup {
  ids: string[]
  x: number
  y: number
}
