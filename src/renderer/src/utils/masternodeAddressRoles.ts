import type { MasternodeDto, WalletAddressDto } from '@renderer/api/types'
import { MASTERNODE_COLLATERAL_PREP_COPY } from '@renderer/constants/masternodeCollateralPrep'

export type MasternodeAddressRole = 'collateral' | 'owner' | 'voting' | 'payout'

const ROLE_ORDER: readonly MasternodeAddressRole[] = ['collateral', 'owner', 'voting', 'payout']

const SINGLE_ROLE_LABELS: Record<MasternodeAddressRole, string> = {
  collateral: 'Masternode collateral',
  owner: 'Masternode owner',
  voting: 'Masternode voting',
  payout: 'Masternode payout',
}

const MULTI_ROLE_LABELS: Record<MasternodeAddressRole, string> = {
  collateral: 'Collateral',
  owner: 'Owner',
  voting: 'Voting',
  payout: 'Payout',
}

const GENERIC_COLLATERAL_LABELS = new Set([
  MASTERNODE_COLLATERAL_PREP_COPY.defaultRegularLabel.trim().toLowerCase(),
  MASTERNODE_COLLATERAL_PREP_COPY.defaultEvoLabel.trim().toLowerCase(),
])

function orderRoles(roles: Iterable<MasternodeAddressRole>): MasternodeAddressRole[] {
  const seen = new Set(roles)
  return ROLE_ORDER.filter(role => seen.has(role))
}

export function collectMasternodeAddressRoles(
  nodes: MasternodeDto[],
  walletAddresses?: ReadonlySet<string>,
): Map<string, MasternodeAddressRole[]> {
  const buckets = new Map<string, Set<MasternodeAddressRole>>()

  const add = (rawAddress: string | null | undefined, role: MasternodeAddressRole): void => {
    const address = rawAddress?.trim() ?? ''
    if (address === '') return
    if (walletAddresses !== undefined && !walletAddresses.has(address)) return
    let set = buckets.get(address)
    if (set === undefined) {
      set = new Set<MasternodeAddressRole>()
      buckets.set(address, set)
    }
    set.add(role)
  }

  for (const node of nodes) {
    add(node.collateralAddress, 'collateral')
    add(node.ownerAddress, 'owner')
    add(node.votingAddress, 'voting')
    const payee = node.payeeAddress?.trim() ?? ''
    if (payee !== '' && !payee.includes(',')) {
      add(payee, 'payout')
    }
    if (node.shares != null) {
      for (const share of node.shares) {
        add(share.ownerAddress, 'owner')
      }
    }
  }

  const result = new Map<string, MasternodeAddressRole[]>()
  for (const [address, set] of buckets) {
    result.set(address, orderRoles(set))
  }
  return result
}

export function formatMasternodeRoleLabel(roles: readonly MasternodeAddressRole[]): string {
  const ordered = orderRoles(roles)
  if (ordered.length === 0) return ''
  if (ordered.length === 1) return SINGLE_ROLE_LABELS[ordered[0]]
  return `Masternode: ${ordered.map(role => MULTI_ROLE_LABELS[role]).join(' · ')}`
}

export function isGenericCollateralLabel(label: string | null | undefined): boolean {
  const normalized = label?.trim().toLowerCase() ?? ''
  return normalized !== '' && GENERIC_COLLATERAL_LABELS.has(normalized)
}

export function mergeMasternodeRoleLabels(
  receiveLabels: ReadonlyMap<string, string>,
  receiving: ReadonlyArray<Pick<WalletAddressDto, 'address' | 'label'>>,
  change: ReadonlyArray<Pick<WalletAddressDto, 'address' | 'label'>>,
  mnRoles: ReadonlyMap<string, MasternodeAddressRole[]>,
): Map<string, string> {
  const result = new Map<string, string>(receiveLabels)
  const ownLabels = new Map<string, string>()

  for (const entry of [...receiving, ...change]) {
    const trimmed = entry.label?.trim() ?? ''
    if (trimmed !== '' && !ownLabels.has(entry.address)) {
      ownLabels.set(entry.address, trimmed)
    }
  }

  const candidates = new Set<string>([...ownLabels.keys(), ...mnRoles.keys()])
  for (const address of candidates) {
    if (result.has(address)) continue
    const ownLabel = ownLabels.get(address)
    const roles = mnRoles.get(address)
    if (ownLabel !== undefined && !isGenericCollateralLabel(ownLabel)) {
      result.set(address, ownLabel)
    } else if (roles !== undefined && roles.length > 0) {
      result.set(address, formatMasternodeRoleLabel(roles))
    } else if (ownLabel !== undefined) {
      result.set(address, ownLabel)
    }
  }

  return result
}
