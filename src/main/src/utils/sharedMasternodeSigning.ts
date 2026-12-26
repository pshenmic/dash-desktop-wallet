import {PrivateKey, recoverHashSigner, Script, signHash, Transaction, utils as sdkUtils} from 'dash-core-sdk'
import type {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {CoreRecipient} from '../types/CoreTransaction'
import {SharedRegistrationShare} from '../types/Masternode'
import {Network} from '../types/Network'

// The digest is displayed byte-reversed like every Dash hash; the signer takes
// the 32 bytes in internal order.
function sharedRegistrationConsentDigest(tx: Transaction): Uint8Array {
  return hexToBytes(tx.consentHash()).toReversed()
}

function sharedDissolveDigest(tx: Transaction): Uint8Array {
  return hexToBytes(tx.dissolveSignHash()).toReversed()
}

export function sharedRegistrationShares(tx: Transaction, network: Network): SharedRegistrationShare[] {
  if (!tx.isSharedRegistration()) throw new Error('Not a shared masternode registration')
  const payload = tx.extraPayload as ProRegTX
  const sdkNetwork = sdkUtils.networkValueToEnumValue(network)
  return (payload.shares ?? []).map((share, index) => ({
    index,
    amountDuffs: share.amount,
    ownerAddress: share.getOwnerAddress(sdkNetwork),
    refundAddress: share.scriptRefund.getAddress(sdkNetwork) ?? null,
    rewardAddress: share.scriptReward.getAddress(sdkNetwork) ?? null,
  }))
}

// The collateral a shared registration creates, which the share table must add
// up to: a participant who consented to a table that disagrees with it would be
// signing a registration Core rejects.
export function sharedRegistrationCollateralDuffs(tx: Transaction, shares: SharedRegistrationShare[]): bigint {
  const template = Script.sharedCollateral().hex()
  const collateral = tx.outputs.find(output => output.script.hex() === template)
  if (collateral == null) throw new Error('A shared registration pays no collateral output')
  const sum = shares.reduce((total, share) => total + share.amountDuffs, 0n)
  if (sum !== collateral.satoshis) {
    throw new Error(`The share table adds up to ${sum} duffs, not the collateral's ${collateral.satoshis}`)
  }
  return collateral.satoshis
}

// Base64 compact signature, the form shared_combine accepts.
export function signSharedRegistrationConsent(tx: Transaction, privateKey: PrivateKey): string {
  return Buffer.from(signHash(sharedRegistrationConsentDigest(tx), privateKey)).toString('base64')
}

export function sharedRegistrationConsentSigner(tx: Transaction, signature: string, network: Network): string {
  return recoverHashSigner(sharedRegistrationConsentDigest(tx), Buffer.from(signature, 'base64'))
    .getAddress(sdkUtils.networkValueToEnumValue(network))
}

export function signSharedDissolve(tx: Transaction, privateKey: PrivateKey): string {
  return bytesToHex(signHash(sharedDissolveDigest(tx), privateKey))
}

export function sharedDissolveSigner(tx: Transaction, signature: string, network: Network): string {
  return recoverHashSigner(sharedDissolveDigest(tx), hexToBytes(signature))
    .getAddress(sdkUtils.networkValueToEnumValue(network))
}

function refundAddress(share: SharedRegistrationShare): string {
  if (share.refundAddress == null) throw new Error(`Share ${share.index + 1} has no valid refund address`)
  return share.refundAddress
}

function splitByShares(total: bigint, amounts: bigint[]): bigint[] {
  const weightTotal = amounts.reduce((sum, amount) => sum + amount, 0n)
  if (weightTotal === 0n) return amounts.map(() => 0n)
  let paid = 0n
  return amounts.map((amount, index) => {
    if (index === amounts.length - 1) return total - paid
    const part = (total * amount) / weightTotal
    paid += part
    return part
  })
}

export function unilateralDissolveOutputs(
  shares: SharedRegistrationShare[],
  actorIndex: number,
  earlyPeriodBlocks: number,
  earlyPenaltyDuffs: bigint,
  registeredHeight: number,
  tipHeight: number,
  feeDuffs: bigint,
): CoreRecipient[] {
  if (!Number.isInteger(actorIndex) || actorIndex < 0 || actorIndex >= shares.length) {
    throw new Error('The acting share is outside the share table')
  }
  const early = tipHeight + 1 - registeredHeight < earlyPeriodBlocks
  const penalty = early ? earlyPenaltyDuffs : 0n
  const nonActors = shares.filter((_, index) => index !== actorIndex)
  const bonuses = penalty > 0n ? splitByShares(penalty, nonActors.map(share => share.amountDuffs)) : nonActors.map(() => 0n)
  const actorRefund = shares[actorIndex].amountDuffs - penalty - feeDuffs
  if (actorRefund <= 0n) throw new Error('The network fee and early-exit penalty leave nothing of the actor share')

  let bonusIndex = 0
  const outputs: CoreRecipient[] = []
  shares.forEach((share, index) => {
    if (index === actorIndex) return
    outputs.push({address: refundAddress(share), amountDuffs: share.amountDuffs + bonuses[bonusIndex++]})
  })
  outputs.push({address: refundAddress(shares[actorIndex]), amountDuffs: actorRefund})
  return outputs
}
