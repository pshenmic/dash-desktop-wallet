import type { IdentityPublicKeyWASM, PrivateKeyWASM } from 'dash-platform-sdk/types.js'
import {
  MAX_IDENTITY_TOKEN_TRANSFER,
  TOKEN_TRANSFER_FEE_RESERVE_CREDITS,
} from '../../../src/constants/tokens'
import { validateTokenNote } from '../../../src/utils/platformTokens'
import { PlatformOperations } from '../../types/messages'
import { broadcast } from '../broadcast'
import { OperationContext, OperationError } from '../types'
import { applySignature, signingKey } from '../identity/signingKey'
import { resolveTokenInfo } from './info'

type Payload = PlatformOperations['tokenTransfer']['payload']
type Result = PlatformOperations['tokenTransfer']['result']

const TOKEN_SIGNING_CANDIDATES: ReadonlyArray<{ purpose: string; securityLevel: string }> = [
  { purpose: 'TRANSFER', securityLevel: 'CRITICAL' },
  { purpose: 'AUTHENTICATION', securityLevel: 'CRITICAL' },
  { purpose: 'AUTHENTICATION', securityLevel: 'HIGH' },
  { purpose: 'AUTHENTICATION', securityLevel: 'MEDIUM' },
]

async function resolveTokenSigningKey(
  payload: Payload,
  ctx: OperationContext,
): Promise<{ privateKey: PrivateKeyWASM; publicKey: IdentityPublicKeyWASM }> {
  let lastError: unknown = null
  for (const candidate of TOKEN_SIGNING_CANDIDATES) {
    try {
      return await signingKey(
        ctx.sdk,
        payload.seed,
        ctx.network,
        payload.fromIdentityId,
        payload.identityIndex,
        candidate.purpose,
        candidate.securityLevel,
      )
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new OperationError('This identity has no signing key for token transfers', 'internal')
}

export async function tokenTransfer(payload: Payload, ctx: OperationContext): Promise<Result> {
  const { sdk } = ctx
  const {
    fromIdentityId,
    tokenId,
    recipientIdentityId,
    amount,
    publicNote,
  } = payload

  if (fromIdentityId === recipientIdentityId) {
    throw new OperationError('Recipient identity must be different from sender', 'internal')
  }
  if (amount <= 0n || amount > MAX_IDENTITY_TOKEN_TRANSFER) {
    throw new OperationError('Token transfer amount is outside Platform limits', 'internal')
  }
  const noteError = validateTokenNote(publicNote)
  if (noteError !== null) {
    throw new OperationError(noteError, 'internal')
  }

  ctx.progress('fetching', 0, 0)
  const resolved = await resolveTokenInfo(sdk, tokenId, 'added', undefined, false)
  if (resolved.token === null) {
    throw new OperationError(
      resolved.unreadable === 'unverified'
        ? 'Could not verify this token on Dash Platform'
        : 'Platform has no token with this ID',
      'internal',
    )
  }
  if (!resolved.token.transferable) {
    throw new OperationError('This token is not transferable', 'internal')
  }
  if (publicNote != null && publicNote.length > 0 && !resolved.token.keepsTransferHistory) {
    throw new OperationError('This token does not keep transfer notes', 'internal')
  }

  const [balanceEntries, recipientIdentity, creditBalance] = await Promise.all([
    sdk.tokens.getIdentityTokensBalances(fromIdentityId, [tokenId]),
    sdk.identities.getIdentityByIdentifier(recipientIdentityId).catch(() => null),
    sdk.identities.getIdentityBalance(fromIdentityId),
  ])

  const tokenBalance = balanceEntries.find(entry => entry.tokenId.base58() === tokenId)?.balance ?? 0n
  if (amount > tokenBalance) {
    throw new OperationError('Amount exceeds available token balance', 'insufficientFunds')
  }
  if (recipientIdentity == null) {
    throw new OperationError('Recipient identity was not found on Dash Platform', 'internal')
  }
  if (creditBalance < TOKEN_TRANSFER_FEE_RESERVE_CREDITS) {
    throw new OperationError('Identity does not have enough credits for the transfer fee', 'insufficientFunds')
  }

  const { privateKey, publicKey } = await resolveTokenSigningKey(payload, ctx)
  const base = await sdk.tokens.createBaseTransition(tokenId, fromIdentityId)
  const st = sdk.tokens.createStateTransition(base, fromIdentityId, 'transfer', {
    identityId: recipientIdentityId,
    amount,
    ...(publicNote != null && publicNote.length > 0 ? { publicNote } : {}),
  })

  ctx.progress('signing', 0, 0)
  applySignature(st, privateKey, publicKey)

  return { stHash: await broadcast(sdk, st, ctx) }
}
