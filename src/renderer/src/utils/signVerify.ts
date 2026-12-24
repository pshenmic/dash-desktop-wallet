import type { Contact, MasternodeDto, WalletAddressDto } from '@renderer/api/types'
import { SIGN_VERIFY_COPY } from '@renderer/constants/tools'
import type { SignAddressOption } from '@renderer/types/Tools'

export function buildSignAddressOptions(
  receiving: WalletAddressDto[],
  change: WalletAddressDto[],
  labelsByAddress: ReadonlyMap<string, string>,
  masternodes: MasternodeDto[] | null,
  walletAddresses: ReadonlySet<string>,
): SignAddressOption[] {
  const seen = new Set<string>()
  const options: SignAddressOption[] = []

  const push = (option: SignAddressOption): void => {
    if (option.address.trim() === '' || seen.has(option.address)) return
    seen.add(option.address)
    options.push(option)
  }

  for (const row of receiving) {
    push({
      address: row.address,
      role: 'receiving',
      label: labelsByAddress.get(row.address) ?? row.label ?? null,
      group: 'wallet',
    })
  }

  for (const row of change) {
    push({
      address: row.address,
      role: 'change',
      label: labelsByAddress.get(row.address) ?? row.label ?? null,
      group: 'wallet',
    })
  }

  for (const node of masternodes ?? []) {
    const canSignOwner = node.ownerAddress != null && (
      node.ownerKeyIndex != null
      || node.importedSigningRoles.includes('owner')
      || walletAddresses.has(node.ownerAddress)
    )
    if (canSignOwner && node.ownerAddress != null) {
      push({
        address: node.ownerAddress,
        role: 'owner',
        label: labelsByAddress.get(node.ownerAddress) ?? null,
        group: 'masternode',
      })
    }
    const canSignVoting = node.votingAddress !== '' && (
      node.votingKeyIndex != null
      || node.importedSigningRoles.includes('voting')
      || walletAddresses.has(node.votingAddress)
    )
    if (canSignVoting) {
      push({
        address: node.votingAddress,
        role: 'voting',
        label: labelsByAddress.get(node.votingAddress) ?? null,
        group: 'masternode',
      })
    }
  }

  return options
}

export function buildVerifyAddressOptions(
  signOptions: SignAddressOption[],
  contacts: Contact[],
): SignAddressOption[] {
  const seen = new Set(signOptions.map(option => option.address))
  const combined = [...signOptions]

  for (const contact of contacts) {
    if (contact.address.trim() === '' || seen.has(contact.address)) continue
    seen.add(contact.address)
    combined.push({
      address: contact.address,
      role: 'contact',
      label: contact.label,
      group: 'contact',
    })
  }

  return combined
}

export function filterSignAddressOptions(
  options: SignAddressOption[],
  query: string,
): SignAddressOption[] {
  const trimmed = query.trim().toLowerCase()
  if (trimmed === '') return options
  return options.filter(option =>
    option.address.toLowerCase().includes(trimmed)
    || (option.label?.toLowerCase().includes(trimmed) ?? false)
    || option.role.toLowerCase().includes(trimmed),
  )
}

export function formatSignMessageError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const lower = raw.toLowerCase()
  if (lower.includes('invalid wallet password') || lower.includes('invalid password')) {
    return SIGN_VERIFY_COPY.invalidPasswordError
  }
  if (lower.includes('entered address is invalid')) {
    return SIGN_VERIFY_COPY.invalidAddressError
  }
  if (lower.includes('not available in this wallet') || lower.includes('does not refer to a key')) {
    return raw
  }
  return raw !== '' ? raw : SIGN_VERIFY_COPY.signingFailedError
}
