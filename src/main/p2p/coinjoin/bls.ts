import { bls } from 'dash-core-sdk'

// Masternode lists encode v2+ operator keys in modern (basic) form and v1 keys
// in legacy form; CoinJoin dsq/dstx signatures always use the basic scheme.
export function verifyOperatorBasicSignature(
  operatorPublicKey: Uint8Array,
  signature: Uint8Array,
  messageHash: Uint8Array,
): boolean {
  if (operatorPublicKey.length !== 48 || signature.length !== 96 || messageHash.length !== 32) {
    return false
  }
  if (bls.blsVerify(signature, messageHash, operatorPublicKey)) {
    return true
  }
  try {
    const basicKey = bls.legacyToBasicPublicKey(operatorPublicKey)
    return bls.blsVerify(signature, messageHash, basicKey)
  } catch {
    return false
  }
}
