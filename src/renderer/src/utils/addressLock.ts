import type { WalletAddressDto } from '@renderer/api/types'
import { nextReceiveCoreAddress, receiveCoreAddresses } from './receiveDefaults'

export function resolveActiveReceiveCoreAddress(params: {
  addresses: WalletAddressDto[]
  claimed: ReadonlySet<string>
  defaultAddress: string | null
  derivedAddress: string | null
}): string | null {
  const { addresses, claimed, defaultAddress, derivedAddress } = params
  const next = nextReceiveCoreAddress(addresses, claimed, defaultAddress)
  if (next != null) return next.address
  if (derivedAddress != null && !claimed.has(derivedAddress)) {
    return derivedAddress
  }
  if (defaultAddress != null && !claimed.has(defaultAddress)) {
    return defaultAddress
  }
  const firstUnused = receiveCoreAddresses(addresses)[0]?.address
  if (firstUnused != null) return firstUnused
  return defaultAddress
}
