import net from 'node:net'
import type {GeoIPCountryResponse} from '../types/GeoIP'

export function serviceAddressHost(serviceAddress: string | null): string | null {
  const value = serviceAddress?.trim()
  if (value == null || value === '') return null
  if (value.includes('://')) {
    try {
      return serviceAddressHost(new URL(value).hostname)
    } catch {
      return null
    }
  }

  let host: string
  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    if (end < 0) return null
    host = value.slice(1, end)
  } else if (net.isIP(value) !== 0) {
    host = value
  } else {
    const colon = value.lastIndexOf(':')
    host = colon < 0 ? value : value.slice(0, colon)
  }

  if (net.isIP(host) === 0) return null
  if (host === '0.0.0.0' || host === '::') return null
  return host
}

export function geoIPCountryCode(response: GeoIPCountryResponse | null | undefined): string | null {
  const code = response?.country_code ?? response?.country?.iso_code ?? null
  return typeof code === 'string' && code !== '' ? code.toUpperCase() : null
}
