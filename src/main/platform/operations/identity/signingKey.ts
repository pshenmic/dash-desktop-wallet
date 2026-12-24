import {DashPlatformSDK} from 'dash-platform-sdk'
import {IdentityPublicKeyWASM, PrivateKeyWASM} from 'dash-platform-sdk/types.js'
import {StateTransitionWASM} from 'pshenmic-dpp'
import {Network} from '../../../src/types/Network'
import {matchIdentityKey} from '../../../src/utils/identityKeys'
import {OperationError} from '../types'
import {DerivedKeyHash} from '../../../src/types/IdentityKeys'
import {IdentityKeySource} from '../../types/messages'


// Needs both the derived private keys and the live key list from the chain, so
// it cannot be split across the process boundary — main sends the identifier
// and the derivation index, nothing more.
export async function signingKey(
  sdk: DashPlatformSDK,
  seed: Uint8Array,
  network: Network,
  identifier: string,
  identityIndex: number,
  purpose = 'TRANSFER',
  securityLevel?: string,
  keyId?: number,
): Promise<{privateKey: PrivateKeyWASM; publicKey: IdentityPublicKeyWASM}> {
  const now = Date.now()
  const identityKeys = (await sdk.identities.getIdentityPublicKeys(identifier))
    .filter(key => key.disabledAt == null && !key.isExpiredAt(now) && (keyId == null || key.keyId === keyId))
  const hdKey = sdk.keyPair.seedToHdKey(seed, network)

  const derived: Array<{keyIndex: number; privateKey: PrivateKeyWASM}> = []
  const hashes: DerivedKeyHash[] = []
  // Every key this wallet registers is derived at its own key id.
  for (const {keyId: keyIndex} of identityKeys) {
    const child = sdk.keyPair.deriveIdentityPrivateKey(hdKey, identityIndex, keyIndex, network)
    if (!child.privateKey) continue
    const privateKey = PrivateKeyWASM.fromBytes(child.privateKey as Uint8Array, network)
    derived.push({keyIndex, privateKey})
    hashes.push({keyIndex, publicKeyHashHex: privateKey.getPublicKeyHash()})
  }

  const match = matchIdentityKey(
    identityKeys.map(key => ({
      keyId: key.keyId, purpose: key.purpose, securityLevel: key.securityLevel, publicKeyHashHex: key.getPublicKeyHash(),
    })),
    hashes,
    purpose,
    securityLevel,
  )
  const privateKey = match != null ? derived.find(entry => entry.keyIndex === match.keyIndex)?.privateKey : undefined
  const publicKey = match != null ? identityKeys.find(key => key.keyId === match.keyId) : undefined
  if (privateKey == null || publicKey == null) {
    throw new OperationError(`This identity has no ${purpose.toLowerCase()} key this wallet can sign with`, 'internal')
  }

  return {privateKey, publicKey}
}

// A masternode identity has no seed index: its key is resolved in main, so the
// worker only matches it to the identity's on-chain key of the requested purpose.
export async function signingKeyFor(
  sdk: DashPlatformSDK,
  network: Network,
  identifier: string,
  source: IdentityKeySource,
  purpose = 'TRANSFER',
  securityLevel?: string,
  keyId?: number,
): Promise<{privateKey: PrivateKeyWASM; publicKey: IdentityPublicKeyWASM}> {
  if (!('privateKey' in source)) {
    return signingKey(sdk, source.seed, network, identifier, source.identityIndex, purpose, securityLevel, keyId)
  }

  const identityKeys = (await sdk.identities.getIdentityPublicKeys(identifier))
    .filter(key => key.disabledAt == null && (keyId == null || key.keyId === keyId))
  const privateKey = PrivateKeyWASM.fromBytes(source.privateKey, network)
  const hash = privateKey.getPublicKeyHash().toLowerCase()
  const publicKey = identityKeys.find(key =>
    key.purpose.toUpperCase() === purpose.toUpperCase()
    && (securityLevel == null || key.securityLevel.toUpperCase() === securityLevel.toUpperCase())
    && key.getPublicKeyHash().toLowerCase() === hash)
  if (publicKey == null) {
    throw new OperationError(`This identity has no ${purpose.toLowerCase()} key this wallet can sign with`, 'internal')
  }

  return {privateKey, publicKey}
}

// The SDK only fills the signature when the transition does not already carry
// one, so the caller assigns it explicitly.
export function applySignature(
  st: StateTransitionWASM,
  privateKey: PrivateKeyWASM,
  publicKey: IdentityPublicKeyWASM,
): void {
  const signature = st.sign(privateKey, publicKey)
  if (st.signature == null || st.signature.length === 0) {
    st.signature = signature
    st.signaturePublicKeyId = publicKey.keyId
  }
}
