import type { ResolvedAddressLabel } from '../types/AddressRow'
import {
  formatMasternodeRoleLabel,
  isGenericCollateralLabel,
  type MasternodeAddressRole,
} from './masternodeAddressRoles'

export function resolveAddressLabel(
  addressLabel: string | null | undefined,
  receiveRequestLabel: string | null | undefined,
): ResolvedAddressLabel {
  const receiveTrimmed = receiveRequestLabel?.trim() ?? ''
  if (receiveTrimmed !== '') {
    return { label: receiveTrimmed, lockedByReceive: true }
  }
  const ownTrimmed = addressLabel?.trim() ?? ''
  return {
    label: ownTrimmed !== '' ? ownTrimmed : null,
    lockedByReceive: false,
  }
}

export function resolveDisplayAddressLabel(
  addressLabel: string | null | undefined,
  receiveRequestLabel: string | null | undefined,
  mnRoles?: readonly MasternodeAddressRole[],
): ResolvedAddressLabel {
  const receiveTrimmed = receiveRequestLabel?.trim() ?? ''
  if (receiveTrimmed !== '') {
    return { label: receiveTrimmed, lockedByReceive: true }
  }
  const ownTrimmed = addressLabel?.trim() ?? ''
  if (ownTrimmed !== '' && !isGenericCollateralLabel(ownTrimmed)) {
    return { label: ownTrimmed, lockedByReceive: false }
  }
  if (mnRoles !== undefined && mnRoles.length > 0) {
    return { label: formatMasternodeRoleLabel(mnRoles), lockedByReceive: false }
  }
  return resolveAddressLabel(addressLabel, receiveRequestLabel)
}

export function matchesAddressQuery(
  address: string,
  label: string | null | undefined,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  if (address.toLowerCase().includes(needle)) return true
  const trimmedLabel = label?.trim() ?? ''
  return trimmedLabel !== '' && trimmedLabel.toLowerCase().includes(needle)
}

