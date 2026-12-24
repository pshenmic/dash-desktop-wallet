import {IdentityPublicKeyInCreationWASM, IdentityUpdateTransitionWASM, PrivateKeyWASM} from 'dash-platform-sdk/types.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {contractBoundsWASM} from '../identity/contractBounds'
import {applySignature, signingKey} from '../identity/signingKey'

type InspectPayload = PlatformOperations['dashPayContractInfo']['payload']
type InspectResult = PlatformOperations['dashPayContractInfo']['result']
type ApprovePayload = PlatformOperations['dashPayAppConnectApprove']['payload']
type ApproveResult = PlatformOperations['dashPayAppConnectApprove']['result']
type RevokePayload = PlatformOperations['dashPayAppConnectRevoke']['payload']
type RevokeResult = PlatformOperations['dashPayAppConnectRevoke']['result']

export async function dashPayContractInfo({contractId}: InspectPayload, {sdk}: OperationContext): Promise<InspectResult> {
  try {
    const contract = await sdk.dataContracts.getDataContractByIdentifier(contractId)
    return {found: true, ownerId: contract.ownerId.base58()}
  } catch {
    return {found: false, ownerId: null}
  }
}

export async function dashPayAppConnectApprove(payload: ApprovePayload, ctx: OperationContext): Promise<ApproveResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, keys} = payload
  if (keys.length === 0) {
    return {stHash: null, keyIds: []}
  }

  const identity = await sdk.identities.getIdentityByIdentifier(identifier)
  const existing = identity.getPublicKeys()
  const firstKeyId = Math.max(0, ...existing.map(key => key.keyId)) + 1

  const master = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'MASTER')
  const hdKey = sdk.keyPair.seedToHdKey(seed, network)

  const added = keys.slice(0, 6).map((spec, index) => {
    const keyId = firstKeyId + index
    const child = sdk.keyPair.deriveIdentityPrivateKey(hdKey, identityIndex, keyId, network)
    if (child.privateKey == null || child.publicKey == null) {
      throw new OperationError(`Could not derive app key ${keyId}`, 'internal')
    }
    return {
      keyId,
      spec,
      privateKey: PrivateKeyWASM.fromBytes(child.privateKey, network),
      publicKey: child.publicKey,
    }
  })

  const inCreation = (signable?: Uint8Array): IdentityPublicKeyInCreationWASM[] =>
    added.map(({keyId, spec, privateKey, publicKey}) =>
      new IdentityPublicKeyInCreationWASM(
        keyId,
        spec.purpose,
        spec.securityLevel,
        'ECDSA_SECP256K1',
        false,
        publicKey,
        signable == null ? undefined : privateKey.sign(signable),
        contractBoundsWASM(spec.contractId != null ? {contractId: spec.contractId, documentType: spec.documentType} : null),
      ),
    )

  ctx.progress('signing', 0, 0)
  const identityNonce = await sdk.identities.getIdentityNonce(identifier) + 1n
  const unsigned = new IdentityUpdateTransitionWASM(
    identifier,
    identity.revision + 1n,
    identityNonce,
    inCreation(),
    [],
  ).toStateTransition()
  const transition = IdentityUpdateTransitionWASM.fromStateTransition(unsigned)
  transition.publicKeyIdsToAdd = inCreation(unsigned.getSignableBytes())
  const st = transition.toStateTransition()
  applySignature(st, master.privateKey, master.publicKey)

  const stHash = await broadcast(sdk, st, ctx)
  return {stHash, keyIds: added.map(entry => entry.keyId)}
}

export async function dashPayAppConnectRevoke(payload: RevokePayload, ctx: OperationContext): Promise<RevokeResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, keyIds} = payload
  if (keyIds.length === 0) return {stHash: null}

  const identity = await sdk.identities.getIdentityByIdentifier(identifier)
  const existingIds = new Set(identity.getPublicKeys().filter(key => key.disabledAt == null).map(key => key.keyId))
  const toDisable = keyIds.filter(id => existingIds.has(id)).slice(0, 10)
  if (toDisable.length === 0) return {stHash: null}

  const master = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'MASTER')
  ctx.progress('signing', 0, 0)
  const identityNonce = await sdk.identities.getIdentityNonce(identifier) + 1n
  const transition = new IdentityUpdateTransitionWASM(
    identifier,
    identity.revision + 1n,
    identityNonce,
    [],
    toDisable,
  )
  const st = transition.toStateTransition()
  applySignature(st, master.privateKey, master.publicKey)

  return {stHash: await broadcast(sdk, st, ctx)}
}
