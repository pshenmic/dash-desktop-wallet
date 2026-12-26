export type CountryFlagSize = 'sm' | 'md'

export interface CountryFlagProps {
  code: string | null | undefined
  className?: string
  size?: CountryFlagSize
  showLabel?: boolean
}

export interface GeoInfoCacheEntry {
  code: string | null
  retryAt: number
}
