import { COUNTRY_CODE_REGEX } from '@renderer/constants/countryFlag'

let cachedRegionNames: Intl.DisplayNames | null | undefined

function getRegionDisplayNames(): Intl.DisplayNames | null {
  if (cachedRegionNames !== undefined) return cachedRegionNames
  try {
    cachedRegionNames = new Intl.DisplayNames(['en'], { type: 'region' })
  } catch {
    cachedRegionNames = null
  }
  return cachedRegionNames
}

export function normalizeCountryCode(code: string | null | undefined): string | null {
  if (typeof code !== 'string') return null
  const normalized = code.trim().toUpperCase()
  return COUNTRY_CODE_REGEX.test(normalized) ? normalized : null
}

export function countryName(code: string | null | undefined): string {
  const normalized = normalizeCountryCode(code)
  if (!normalized) return ''
  try {
    return getRegionDisplayNames()?.of(normalized) || normalized
  } catch {
    return normalized
  }
}
