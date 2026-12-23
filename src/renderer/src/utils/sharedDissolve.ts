import type { MasternodeDto } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTERING_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import type { SharedDissolveActorOption } from '@renderer/types/SharedDissolve'
import { isSharedNode, shareRatio } from '@renderer/utils/masternodeNodes'

export function signableShareActors(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): SharedDissolveActorOption[] {
  const shares = node.shares
  if (shares == null || shares.length === 0) return []
  const totalDuffs = shares.reduce((sum, share) => sum + share.amountDuffs, 0n)
  const result: SharedDissolveActorOption[] = []
  for (let actorIndex = 0; actorIndex < shares.length; actorIndex++) {
    const share = shares[actorIndex]
    const isWalletDerived = share.keyIndex != null || (walletAddresses?.has(share.ownerAddress) ?? false)
    const isImportedSignable = share.imported && share.canSign
    if (!isWalletDerived && !isImportedSignable) continue
    result.push({
      actorIndex,
      ownerAddress: share.ownerAddress,
      amountDuffs: share.amountDuffs,
      ratio: shareRatio(share.amountDuffs, totalDuffs),
      origin: isWalletDerived ? 'wallet' : 'imported',
    })
  }
  return result
}

export function resolveActingShare(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): SharedDissolveActorOption | null {
  return signableShareActors(node, walletAddresses)[0] ?? null
}

export function canDissolveSharedNode(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  if (!isSharedNode(node) || node.status === REGISTERING_MASTERNODE_STATUS) return false
  if (node.shares == null || node.shares.length === 0) return true
  return signableShareActors(node, walletAddresses).length > 0
}

export function dissolveSharedNodeDisabledReason(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): string | undefined {
  if (!isSharedNode(node) || canDissolveSharedNode(node, walletAddresses)) return undefined
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingRegistrationSecondary
  return DISSOLVE_SHARED_COPY.shareOwnerKeyRequired
}
