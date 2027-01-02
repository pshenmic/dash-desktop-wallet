import type { CountryFlagSize } from '@renderer/types/CountryFlag'

export const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/

export const COUNTRY_FLAG_SIZE_CLASSES: Record<CountryFlagSize, string> = {
  sm: 'h-3 w-4',
  md: 'h-3.5 w-[1.1667rem]',
}

export const GEO_INFO_DEBOUNCE_MS = 100

export const GEO_INFO_NULL_RETRY_MS = 5_000
