export type MarketplaceView = 'forSale' | 'all'

export type MarketplaceHistoryKind = 'registered' | 'priceSet' | 'purchased' | 'transferred'

export interface MarketplaceName {
  documentId: string
  label: string
  normalizedLabel: string
  fullName: string
  ownerId: string
  creatorId: string | null
  priceCredits: bigint | null
  createdAtMs: number | null
  updatedAtMs: number | null
  transferredAtMs: number | null
}

export interface MarketplaceHistoryEvent {
  kind: MarketplaceHistoryKind
  atMs: number
  priceCredits?: bigint
  seller?: string
  buyer?: string
  from?: string
  to?: string
}

export interface MarketplaceBrowseQuery {
  prefix?: string
  view?: MarketplaceView
  limit?: number
  startAfter?: string | null
}

export interface MarketplaceBrowseResult {
  items: MarketplaceName[]
  nextCursor: string | null
  scannedCount: number
}

export interface MarketplaceDetailResult {
  name: MarketplaceName
  history: MarketplaceHistoryEvent[]
}

export interface MarketplaceTradeResult {
  stHash: string
  name: MarketplaceName
}

export interface MarketplaceAffordability {
  ok: boolean
  requiredCredits: bigint
  shortfallCredits: bigint
}
