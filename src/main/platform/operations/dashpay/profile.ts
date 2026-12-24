import {DocumentWASM} from 'dash-platform-sdk/types.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {DASHPAY_CONTRACT_ID} from '../../../src/constants/credits'
import {PROFILE_DOCUMENT_TYPE} from '../../../src/constants/dashPayEnhancements'
import {decodeTipAddressBytes, encodeTipAddressBytes} from '../../../src/utils/dashPayProfile'
import {applySignature, signingKey} from '../identity/signingKey'

type GetPayload = PlatformOperations['dashPayProfileGet']['payload']
type GetResult = PlatformOperations['dashPayProfileGet']['result']
type UpdatePayload = PlatformOperations['dashPayProfileUpdate']['payload']
type UpdateResult = PlatformOperations['dashPayProfileUpdate']['result']

async function fetchProfileDocument(ctx: OperationContext, identifier: string): Promise<DocumentWASM | null> {
  const docs = await ctx.sdk.documents.query(
    DASHPAY_CONTRACT_ID,
    PROFILE_DOCUMENT_TYPE,
    [['$ownerId', '==', identifier]],
    undefined,
    1,
  )
  return docs[0] ?? null
}

function parseProfileDocument(identifier: string, doc: DocumentWASM | null): GetResult {
  if (doc == null) {
    return {
      identifier,
      documentId: null,
      revision: null,
      displayName: null,
      publicMessage: null,
      avatarUrl: null,
      avatarHash: null,
      avatarFingerprint: null,
      corePaymentAddress: null,
      platformPaymentAddress: null,
      shieldedPaymentAddress: null,
      updatedAt: null,
    }
  }
  const props = doc.properties as Record<string, unknown>
  const str = (key: string): string | null => {
    const value = props[key]
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
  }
  const updatedAtRaw = doc.updatedAt ?? doc.createdAt ?? null
  return {
    identifier,
    documentId: doc.id.base58(),
    revision: doc.revision != null ? Number(doc.revision) : null,
    displayName: str('displayName'),
    publicMessage: str('publicMessage'),
    avatarUrl: str('avatarUrl'),
    avatarHash: decodeHexOrString(props['avatarHash']),
    avatarFingerprint: decodeHexOrString(props['avatarFingerprint']),
    corePaymentAddress: decodeTipAddressBytes(props['corePaymentAddress']),
    platformPaymentAddress: decodeTipAddressBytes(props['platformPaymentAddress']),
    shieldedPaymentAddress: decodeTipAddressBytes(props['shieldedPaymentAddress']),
    updatedAt: updatedAtRaw != null ? Number(updatedAtRaw) : null,
  }
}

function decodeHexOrString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  if (value instanceof Uint8Array && value.byteLength > 0) return Buffer.from(value).toString('hex')
  if (Array.isArray(value) && value.length > 0 && value.every(entry => typeof entry === 'number')) {
    return Buffer.from(value).toString('hex')
  }
  return null
}

export async function dashPayProfileGet({identifier}: GetPayload, ctx: OperationContext): Promise<GetResult> {
  const doc = await fetchProfileDocument(ctx, identifier)
  return parseProfileDocument(identifier, doc)
}

export async function dashPayProfileUpdate(payload: UpdatePayload, ctx: OperationContext): Promise<UpdateResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex} = payload
  const existing = await fetchProfileDocument(ctx, identifier)
  const existingProps = (existing?.properties ?? {}) as Record<string, unknown>

  const nextData: Record<string, unknown> = {...existingProps}

  if (payload.profile != null) {
    assignOptional(nextData, 'displayName', payload.profile.displayName)
    assignOptional(nextData, 'publicMessage', payload.profile.publicMessage)
    assignOptional(nextData, 'avatarUrl', payload.profile.avatarUrl)
    if (payload.profile.avatarUrl != null && payload.profile.avatarHash != null) {
      nextData['avatarHash'] = Buffer.from(payload.profile.avatarHash, 'hex')
    } else if (payload.profile.avatarUrl == null) {
      delete nextData['avatarHash']
    }
    if (payload.profile.avatarUrl != null && payload.profile.avatarFingerprint != null) {
      nextData['avatarFingerprint'] = Buffer.from(payload.profile.avatarFingerprint, 'hex')
    } else if (payload.profile.avatarUrl == null) {
      delete nextData['avatarFingerprint']
    }
  }

  if (payload.tipUpdate != null) {
    const field = payload.tipUpdate.kind === 'core'
      ? 'corePaymentAddress'
      : payload.tipUpdate.kind === 'platform'
        ? 'platformPaymentAddress'
        : 'shieldedPaymentAddress'
    if (payload.tipUpdate.address == null) {
      delete nextData[field]
    } else {
      nextData[field] = encodeTipAddressBytes(payload.tipUpdate.address)
    }
  }

  if (Object.keys(nextData).length === 0) {
    throw new OperationError('Profile must include at least one field', 'internal')
  }

  const auth = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  const nonce = await sdk.identities.getIdentityContractNonce(identifier, DASHPAY_CONTRACT_ID) + 1n
  const nextRevision = existing?.revision != null ? BigInt(existing.revision) + 1n : 1n

  const doc = existing != null
    ? new DocumentWASM(nextData, PROFILE_DOCUMENT_TYPE, nextRevision, DASHPAY_CONTRACT_ID, identifier, existing.id, identifier, nonce)
    : sdk.documents.create(DASHPAY_CONTRACT_ID, PROFILE_DOCUMENT_TYPE, nextData, identifier, nonce, nextRevision)

  ctx.progress('signing', 0, 0)
  const st = sdk.documents.createStateTransition(
    doc,
    existing != null ? 'replace' : 'create',
    {identityContractNonce: nonce},
  )
  applySignature(st, auth.privateKey, auth.publicKey)

  const stHash = await broadcast(sdk, st, ctx)
  return {
    stHash,
    profile: parseProfileDocument(identifier, doc),
  }
}

function assignOptional(target: Record<string, unknown>, key: string, value: string | null): void {
  if (value == null || value.length === 0) delete target[key]
  else target[key] = value
}
