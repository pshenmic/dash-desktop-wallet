import type {
  AtmFilter,
  AtmKind,
  AtmQuery,
  ExploreBounds,
  ExploreCoord,
  ExploreSort,
  MerchantQuery,
  MerchantScope,
  MerchantSummaryDto,
  PaymentFilter,
} from '@renderer/api/types'
import { EXPLORE_PAGE_SIZE } from '@renderer/constants/explore'

export type DistanceUnit = 'km' | 'mi'

const KM_PER_MI = 1.609344
const MILE_REGIONS = new Set(['US', 'GB', 'LR', 'MM'])

export function detectDistanceUnit(locale?: string): DistanceUnit {
  const value = locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US')
  try {
    const region = new Intl.Locale(value).region ?? ''
    return MILE_REGIONS.has(region) ? 'mi' : 'km'
  } catch {
    return 'km'
  }
}

export function formatDistance(km: number | null | undefined, unit: DistanceUnit = 'km'): string | null {
  if (km == null || !Number.isFinite(km)) return null
  const dist = unit === 'mi' ? km / KM_PER_MI : km
  const rounded = Math.max(0.1, dist)
  const digits = rounded < 10 ? 1 : 0
  return `${rounded.toFixed(digits)} ${unit}`
}

export function formatDiscountBps(bps: number): string | null {
  if (!Number.isFinite(bps) || bps <= 0) return null
  const pct = bps / 100
  const formatted = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, '')
  return `${formatted}% off`
}

export function merchantMonogram(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  return (words[0] ?? '?').slice(0, 2).toUpperCase()
}

export function monogramToneIndex(name: string, bucketCount = 6): number {
  let h = 0
  for (const ch of name) {
    h = (h * 31 + (ch.codePointAt(0) ?? 0)) % bucketCount
  }
  return Math.abs(h) % bucketCount
}

export function merchantSubtitle(m: Pick<MerchantSummaryDto, 'kind' | 'nearest' | 'locations'>): string {
  if (m.kind === 'online') return 'Online'
  if (m.nearest) {
    const line = [m.nearest.address[0], m.nearest.city].filter(Boolean).join(', ')
    if (line.length > 0) return line
  }
  if (m.locations > 1) return `${m.locations} locations`
  if (m.kind === 'both') return 'Online & in store'
  return 'In store'
}

export function atmKindLabel(kind: AtmKind): string {
  if (kind === 'buyAndSell') return 'Buy & Sell'
  if (kind === 'sell') return 'Sell'
  return 'Buy'
}

export function formatDirectoryDate(timestampMs: number): string {
  try {
    return new Date(timestampMs).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return ''
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${Math.round(bytes)} B`
}

export function buildMerchantQuery(params: {
  text: string
  scope: MerchantScope
  payment: PaymentFilter
  sort: ExploreSort
  at: ExploreCoord | null
  bounds?: ExploreBounds | null
  offset?: number
  limit?: number
}): MerchantQuery {
  return {
    text: params.text.trim(),
    scope: params.scope,
    payment: params.payment,
    at: params.scope === 'online' ? null : params.at,
    radiusKm: params.scope === 'nearby' && !params.bounds ? 50 : null,
    bounds: params.scope === 'online' ? null : (params.bounds ?? null),
    territory: null,
    sort: params.sort,
    offset: params.offset ?? 0,
    limit: params.limit ?? EXPLORE_PAGE_SIZE,
  }
}

export function buildAtmQuery(params: {
  text: string
  filter: AtmFilter
  at: ExploreCoord | null
  bounds: ExploreBounds | null
  offset?: number
  limit?: number
}): AtmQuery {
  return {
    text: params.text.trim(),
    filter: params.filter,
    at: params.at,
    radiusKm: null,
    bounds: params.bounds,
    sort: params.at ? 'distance' : 'name',
    offset: params.offset ?? 0,
    limit: params.limit ?? EXPLORE_PAGE_SIZE,
  }
}
