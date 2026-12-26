import type { ListedUtxo, MasternodeDto, WalletAddressDto } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  EVO_MASTERNODE_TYPE,
  MASTERNODE_COLLATERAL_DUFFS,
  REGISTERING_MASTERNODE_STATUS,
  REGULAR_MASTERNODE_TYPE,
} from '@renderer/constants/masternodes'
import { DISSOLVE_REGULAR_COPY } from '@renderer/constants/regularDissolve'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import type {
  ExecuteRegularDissolveDeps,
  ExecuteRegularDissolveInput,
  ExecuteRegularDissolveOutcome,
} from '@renderer/types/RegularDissolve'
import { isSharedNode, nodeCollateralDisplay } from '@renderer/utils/masternodeNodes'

export function canDissolveRegularNode(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  if (
    isSharedNode(node)
    || node.status === REGISTERING_MASTERNODE_STATUS
    || node.status === DISSOLVING_MASTERNODE_STATUS
    || node.status === DISSOLVED_MASTERNODE_STATUS
  ) {
    return false
  }
  return node.collateralTxid != null
    && node.collateralVout != null
    && node.collateralAddress != null
    && (walletAddresses?.has(node.collateralAddress) ?? false)
}

export function dissolveRegularNodeDisabledReason(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): string | undefined {
  if (isSharedNode(node) || canDissolveRegularNode(node, walletAddresses)) return undefined
  if (node.status === DISSOLVED_MASTERNODE_STATUS) return NODE_DETAIL_COPY.dissolvedDisabledReason
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingRegistrationSecondary
  if (node.status === DISSOLVING_MASTERNODE_STATUS) return DISSOLVE_REGULAR_COPY.pendingDissolutionReason
  if (node.collateralTxid == null || node.collateralVout == null || node.collateralAddress == null) {
    return DISSOLVE_REGULAR_COPY.collateralMissing
  }
  return DISSOLVE_REGULAR_COPY.collateralNotInWallet
}

export function isUnusedReceivingAddress(
  address: Pick<WalletAddressDto, 'isUsed' | 'txCount' | 'balance'>,
): boolean {
  return !address.isUsed && address.txCount === 0 && address.balance === 0n
}

export function pickFreshReceivingAddress(
  receiving: readonly WalletAddressDto[],
  claimedAddresses?: ReadonlySet<string>,
  labelsByAddress?: ReadonlyMap<string, string>,
): string {
  const unused = receiving.filter(isUnusedReceivingAddress)
  const freshUnlabeled = unused.find((entry) => {
    if (claimedAddresses?.has(entry.address)) return false
    const ownLabel = entry.label?.trim() ?? ''
    const requestLabel = labelsByAddress?.get(entry.address)?.trim() ?? ''
    return ownLabel === '' && requestLabel === ''
  })
  if (freshUnlabeled != null) return freshUnlabeled.address
  if (unused[0] != null) return unused[0].address
  return receiving[0]?.address ?? ''
}

export function findCollateralUtxo(
  utxos: readonly ListedUtxo[],
  txid: string | null,
  vout: number | null,
): ListedUtxo | null {
  if (txid == null || vout == null) return null
  const needle = txid.trim().toLowerCase()
  if (needle === '') return null
  return utxos.find(
    (utxo) => utxo.txid.trim().toLowerCase() === needle && utxo.vout === vout,
  ) ?? null
}

export function regularCollateralAmountDuffs(
  node: Pick<MasternodeDto, 'type'>,
  utxo?: Pick<ListedUtxo, 'satoshis'> | null,
): bigint | null {
  if (utxo != null) return utxo.satoshis
  if (node.type === EVO_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Evo
  if (node.type === REGULAR_MASTERNODE_TYPE) return MASTERNODE_COLLATERAL_DUFFS.Regular
  return null
}

export function calculateRegularDissolveNetDuffs(
  collateralDuffs: bigint | null,
  feeDuffs: bigint | null,
): bigint | null {
  if (collateralDuffs == null || feeDuffs == null) return null
  return collateralDuffs - feeDuffs
}

export function regularDissolveWarningText(nodeType: string): string {
  const display = nodeCollateralDisplay(nodeType)
  const label = display === NODE_DETAIL_COPY.unavailable ? DISSOLVE_REGULAR_COPY.defaultCollateralLabel : display
  return DISSOLVE_REGULAR_COPY.warningTemplate.replace('{collateral}', label)
}

export async function executeRegularDissolve(
  input: ExecuteRegularDissolveInput,
  deps: ExecuteRegularDissolveDeps,
): Promise<ExecuteRegularDissolveOutcome> {
  const { walletId, proTxHash, txid, vout, targetAddress, password, fallbackFeeDuffs } = input

  const ok = await deps.verifyWalletPassword(walletId, password)
  if (!ok) return { ok: false, invalidPassword: true }

  const utxos = await deps.getUtxos(walletId)
  const collateralUtxo = findCollateralUtxo(utxos, txid, vout)
  if (collateralUtxo == null) {
    throw new Error(DISSOLVE_REGULAR_COPY.collateralUtxoNotFound)
  }

  let unlockedByUs = false
  try {
    if (collateralUtxo.isLocked) {
      await deps.setUtxoLocked(walletId, txid, vout, false)
      unlockedByUs = true
    }

    let quotedFeeDuffs: bigint | null = null
    try {
      const feeQuote = await deps.estimateFee(walletId, TransferOperation.CoreSend, {
        amountCredits: 0n,
        recipient: targetAddress,
        amountDuffs: 0n,
        coreSource: { kind: 'outpoints', outpoints: [{ txid, vout }] },
      })
      quotedFeeDuffs = feeQuote.feeDuffs
    } catch {
      quotedFeeDuffs = null
    }

    const feeDuffs = quotedFeeDuffs ?? fallbackFeeDuffs ?? null
    if (feeDuffs == null) {
      throw new Error(DISSOLVE_REGULAR_COPY.feeUnavailable)
    }

    const sendAmountDuffs = collateralUtxo.satoshis - feeDuffs
    if (sendAmountDuffs <= 0n) {
      throw new Error(DISSOLVE_REGULAR_COPY.insufficientCollateral)
    }

    const res = await deps.sendTransaction(
      walletId,
      [{ address: targetAddress, amountDuffs: sendAmountDuffs }],
      password,
      { kind: 'outpoints', outpoints: [{ txid, vout }] },
    )

    deps.recordPendingDissolve(walletId, {
      proTxHash,
      txid: res.txid,
      createdAt: (deps.now ?? Date.now)(),
    })
    deps.refreshAfterDissolve?.(walletId)

    return {
      ok: true,
      result: {
        txid: res.txid,
        feeDuffs,
        netAmountDuffs: sendAmountDuffs,
        targetAddress,
        unlockedCollateral: unlockedByUs,
      },
    }
  } catch (error) {
    if (unlockedByUs) {
      await deps.setUtxoLocked(walletId, txid, vout, true).catch(() => {})
    }
    throw error
  }
}
