import type { WalletAddressDto } from '@renderer/api/types'
import { DASH_UNIT } from '@renderer/constants/balance'
import { POOL_PREP_ROLE_META, POOL_PREP_ROLE_ORDER } from '@renderer/constants/sharedRegistration'
import type {
  PoolAddressAllocationMode,
  PoolPreparedAddresses,
  PoolUtxoCandidate,
  SharedPoolUtxoOption,
} from '@renderer/types/SharedRegistration'
import { compareBigIntsDescending, davToDash } from '@renderer/utils/balance'
import { receiveCoreAddresses } from '@renderer/utils/receiveDefaults'

export function cleanUnusedReceivingAddresses(
  receiving: readonly WalletAddressDto[],
  claimedAddresses: ReadonlySet<string> = new Set(),
): WalletAddressDto[] {
  return receiveCoreAddresses([...receiving]).filter(entry => !claimedAddresses.has(entry.address))
}

export function eligibleSharedPoolUtxos(utxos: readonly PoolUtxoCandidate[]): SharedPoolUtxoOption[] {
  return utxos
    .filter(utxo => !utxo.isLocked && utxo.collateral !== true && utxo.height > 0 && utxo.satoshis > 0n)
    .sort((a, b) => compareBigIntsDescending(a.satoshis, b.satoshis))
    .map(utxo => ({
      utxo,
      outpoint: `${utxo.txid}:${utxo.vout}`,
    }))
}

export function allSharedFundingCoins(utxos: readonly PoolUtxoCandidate[]): SharedPoolUtxoOption[] {
  return utxos
    .filter(utxo => utxo.collateral !== true && utxo.satoshis > 0n)
    .sort((a, b) => {
      const lockDiff = (a.isLocked ? 1 : 0) - (b.isLocked ? 1 : 0)
      if (lockDiff !== 0) return lockDiff
      const confDiff = (b.height > 0 ? 1 : 0) - (a.height > 0 ? 1 : 0)
      if (confDiff !== 0) return confDiff
      return compareBigIntsDescending(a.satoshis, b.satoshis)
    })
    .map(utxo => ({
      utxo,
      outpoint: `${utxo.txid}:${utxo.vout}`,
    }))
}

export function resolvePoolAddresses(params: {
  mode: PoolAddressAllocationMode
  receiving: readonly WalletAddressDto[]
  claimedAddresses?: ReadonlySet<string>
  selectedFundingAddress?: string | null
  pinnedAddresses?: Partial<PoolPreparedAddresses>
}): {
  addresses: PoolPreparedAddresses
  missingCount: number
  availableUnusedCount: number
} {
  const unused = cleanUnusedReceivingAddresses(params.receiving, params.claimedAddresses)
  const validWalletAddresses = new Set(params.receiving.filter(entry => !entry.isLocked).map(entry => entry.address))
  const explicitFunding = params.selectedFundingAddress ?? null
  const pinnedFunding = params.pinnedAddresses?.funding != null && validWalletAddresses.has(params.pinnedAddresses.funding)
    ? params.pinnedAddresses.funding
    : null
  const funding = explicitFunding ?? pinnedFunding

  if (params.mode === 'single') {
    const pinnedOwner = params.pinnedAddresses?.owner != null && validWalletAddresses.has(params.pinnedAddresses.owner)
      ? params.pinnedAddresses.owner
      : null
    const chosen = funding ?? pinnedOwner ?? unused[0]?.address ?? null
    return {
      addresses: {
        funding,
        owner: chosen,
        reward: chosen,
        refund: chosen,
      },
      missingCount: chosen == null ? 1 : 0,
      availableUnusedCount: unused.length,
    }
  }

  const taken = new Set<string>(funding != null ? [funding] : [])
  let cursor = 0
  const pickUnused = (): string | null => {
    while (cursor < unused.length) {
      const candidate = unused[cursor].address
      cursor += 1
      if (!taken.has(candidate)) {
        taken.add(candidate)
        return candidate
      }
    }
    return null
  }

  const pickRole = (pinned: string | null | undefined): string | null => {
    if (pinned != null && validWalletAddresses.has(pinned) && !taken.has(pinned)) {
      taken.add(pinned)
      return pinned
    }
    return pickUnused()
  }

  const owner = pickRole(params.pinnedAddresses?.owner)
  const reward = pickRole(params.pinnedAddresses?.reward)
  const refund = pickRole(params.pinnedAddresses?.refund)
  const missingCount = [owner, reward, refund].filter(value => value == null).length

  return {
    addresses: { funding, owner, reward, refund },
    missingCount,
    availableUnusedCount: unused.length,
  }
}

export function formatPreparedPoolCopyText(
  mode: PoolAddressAllocationMode,
  addresses: PoolPreparedAddresses,
  selectedUtxo: PoolUtxoCandidate | null,
): string {
  const lines: string[] = []
  if (mode === 'single') {
    if (addresses.owner != null) lines.push(`Address: ${addresses.owner}`)
  } else {
    for (const role of POOL_PREP_ROLE_ORDER) {
      const address = addresses[role]
      if (address != null) lines.push(`${POOL_PREP_ROLE_META[role].title}: ${address}`)
    }
  }
  if (selectedUtxo != null) {
    lines.push(`Funding UTXO: ${selectedUtxo.txid}:${selectedUtxo.vout} (${davToDash(selectedUtxo.satoshis)} ${DASH_UNIT})`)
  }
  return lines.join('\n')
}
