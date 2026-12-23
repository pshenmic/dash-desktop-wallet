import { ExtraPayload, Transaction, TransactionType } from 'dash-core-sdk'
import type { MasternodeDto, Network, SharedRegistrationSignatureDto } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTERING_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import {
  COMPACT_SIGNATURE_HEX_LENGTH,
  DISSOLVE_SHARED_COPY,
  PRO_DIS_TX_MIN_HEX_LENGTH,
} from '@renderer/constants/sharedDissolve'
import { SharedDissolveMode } from '@renderer/enums/Masternodes'
import type {
  DecodedSharedDissolveTx,
  SharedDissolveActorOption,
  SharedDissolveDecodedInput,
  SharedDissolveDecodedOutput,
} from '@renderer/types/SharedDissolve'
import { isSharedNode, shareRatio } from '@renderer/utils/masternodeNodes'
import { formatConsentSignaturesForCopy, normalizeSharedTxHex } from '@renderer/utils/sharedRegistration'
import { classifyOutputScript } from '@renderer/utils/signTransaction'

export function isPlausibleDissolveTxHex(hex: string): boolean {
  return hex.length >= PRO_DIS_TX_MIN_HEX_LENGTH
    && hex.length % 2 === 0
    && /^[0-9a-fA-F]+$/.test(hex)
}

export function isFilledCompactSignature(sig: string): boolean {
  return sig.length === COMPACT_SIGNATURE_HEX_LENGTH
    && /^[0-9a-fA-F]+$/.test(sig)
    && /[1-9a-fA-F]/.test(sig)
}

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

export function canDissolveSharedNode(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): boolean {
  return isSharedNode(node)
    && node.status !== REGISTERING_MASTERNODE_STATUS
    && signableShareActors(node, walletAddresses).length > 0
}

export function dissolveSharedNodeDisabledReason(
  node: MasternodeDto,
  walletAddresses?: ReadonlySet<string>,
): string | undefined {
  if (!isSharedNode(node) || canDissolveSharedNode(node, walletAddresses)) return undefined
  if (node.status === REGISTERING_MASTERNODE_STATUS) return NODE_DETAIL_COPY.pendingRegistrationSecondary
  if (node.shares == null || node.shares.length === 0) return DISSOLVE_SHARED_COPY.sharesPendingReason
  return DISSOLVE_SHARED_COPY.shareOwnerKeyRequired
}

export function decodeSharedDissolveTransaction(
  rawHex: string,
  network: Network | null,
  expectedNode?: Pick<MasternodeDto, 'proTxHash' | 'collateralTxid' | 'collateralVout'>,
): DecodedSharedDissolveTx {
  const normalizedHex = normalizeSharedTxHex(rawHex)
  if (!isPlausibleDissolveTxHex(normalizedHex)) {
    throw new Error(DISSOLVE_SHARED_COPY.invalidHexError)
  }

  let tx: Transaction
  try {
    tx = Transaction.fromHex(normalizedHex)
  } catch {
    throw new Error(DISSOLVE_SHARED_COPY.notDissolveTxError)
  }

  if (
    tx.type !== TransactionType.TRANSACTION_PROVIDER_DISSOLVE
    || !(tx.extraPayload instanceof ExtraPayload.ProDisTx)
  ) {
    throw new Error(DISSOLVE_SHARED_COPY.notDissolveTxError)
  }

  const payload = tx.extraPayload
  const expectedCollateralTxid = expectedNode?.collateralTxid?.toLowerCase() ?? null
  const expectedCollateralVout = expectedNode?.collateralVout ?? null
  const hasExpectedCollateral = expectedCollateralTxid != null && expectedCollateralVout != null

  const inputs: SharedDissolveDecodedInput[] = tx.inputs.map((input, index) => {
    const txId = input.getTxIdHex()
    return {
      index,
      txId,
      vOut: input.vOut,
      matchesCollateral: hasExpectedCollateral
        && txId.toLowerCase() === expectedCollateralTxid
        && input.vOut === expectedCollateralVout,
    }
  })

  const outputs: SharedDissolveDecodedOutput[] = tx.outputs.map((output, index) => {
    const classified = classifyOutputScript(output.script, network)
    return {
      index,
      address: classified.address,
      amountDuffs: output.satoshis,
      scriptLabel: classified.scriptLabel,
      scriptHex: output.script.hex(),
    }
  })

  const sigs = [...payload.sigs]
  const signedSigCount = sigs.filter(isFilledCompactSignature).length
  const totalOutputDuffs = outputs.reduce((sum, output) => sum + output.amountDuffs, 0n)

  return {
    txid: tx.hash(),
    hex: tx.hex(),
    version: payload.version,
    proTxHash: payload.proTxHash,
    actorIndex: payload.actorIndex,
    sigCount: sigs.length,
    signedSigCount,
    sigs,
    inferredMode: sigs.length === 1 ? SharedDissolveMode.Unilateral : SharedDissolveMode.Cooperative,
    dissolveSignHash: tx.dissolveSignHash(),
    inputs,
    outputs,
    totalOutputDuffs,
    matchesNodeProTxHash: expectedNode == null
      || payload.proTxHash.toLowerCase() === expectedNode.proTxHash.toLowerCase(),
    spendsNodeCollateral: hasExpectedCollateral
      ? inputs.some(input => input.matchesCollateral)
      : null,
  }
}

export function validateDecodedDissolveTx(
  decoded: DecodedSharedDissolveTx,
  node: Pick<MasternodeDto, 'proTxHash' | 'shares'>,
): string | null {
  if (!decoded.matchesNodeProTxHash) return DISSOLVE_SHARED_COPY.proTxHashMismatchError
  if (decoded.spendsNodeCollateral === false) return DISSOLVE_SHARED_COPY.collateralMismatchError
  if (decoded.sigCount === 0) return DISSOLVE_SHARED_COPY.emptySignaturesError
  if (node.shares != null && node.shares.length > 0 && decoded.actorIndex >= node.shares.length) {
    return DISSOLVE_SHARED_COPY.actorIndexOutOfRangeError
  }
  return null
}

export function formatDissolveSignaturesForCopy(
  signatures: SharedRegistrationSignatureDto[],
): string {
  return formatConsentSignaturesForCopy(signatures)
}
