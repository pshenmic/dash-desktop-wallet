import type {CountryResponse} from 'mmdb-lib'

export interface GeoIPCountryResponse extends CountryResponse {
  readonly country_code?: string | null
}

export interface GeoIPReleaseAsset {
  name: string
  browser_download_url: string
  digest?: string | null
}

export interface GeoIPRelease {
  assets?: GeoIPReleaseAsset[]
}

export interface GeoIPLookup {
  countryCode(serviceAddress: string | null): string | null
}

export type GeoIPCountries = Record<string, string | null>
