import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {
  BatchedTransitionWASM,
  BatchTransitionWASM,
  DocumentActionFeeAgreementWASM,
  DocumentPurchaseTransitionWASM,
  DocumentWASM,
  IdentifierWASM,
} from 'pshenmic-dpp'
import type {DocumentTransitionType} from 'dash-platform-sdk/types.js'
import {
  MARKETPLACE_ACTION_FEE_TOLERANCE_PERCENT,
  MARKETPLACE_MAX_PRICE_CREDITS,
  MARKETPLACE_MIN_FEE_RESERVE_CREDITS,
} from '../../../src/constants/usernameMarketplace'
import {purchaseReserveCredits, validateBase58Identifier} from '../../../src/utils/usernameMarketplace'
import {PlatformOperations} from '../../types/messages'
import {broadcast} from '../broadcast'
import {applySignature, signingKey} from '../identity/signingKey'
import {OperationContext, OperationError} from '../types'
import {domainToMarketplaceName} from './browse'

type SetPricePayload = PlatformOperations['marketplaceSetPrice']['payload']
type SetPriceResult = PlatformOperations['marketplaceSetPrice']['result']
type PurchasePayload = PlatformOperations['marketplacePurchase']['payload']
type PurchaseResult = PlatformOperations['marketplacePurchase']['result']
type TransferPayload = PlatformOperations['marketplaceTransfer']['payload']
type TransferResult = PlatformOperations['marketplaceTransfer']['result']

async function fetchDomainById(ctx: OperationContext, documentId: string): Promise<DocumentWASM> {
  if (!validateBase58Identifier(documentId)) {
    throw new OperationError('Invalid username document ID', 'internal')
  }
  const [domain] = await ctx.sdk.documents.query(
    DPNS_DATA_CONTRACT_ID,
    'domain',
    [['$id', '==', documentId]],
    [],
    1,
  )
  if (domain == null) {
    throw new OperationError('Username document not found on Dash Platform', 'internal')
  }
  return domain
}

async function resolveFeeAgreement(
  ctx: OperationContext,
  action: DocumentTransitionType,
): Promise<DocumentActionFeeAgreementWASM | undefined> {
  try {
    return await ctx.sdk.documents.getActionFeeAgreement(
      DPNS_DATA_CONTRACT_ID,
      'domain',
      action,
      MARKETPLACE_ACTION_FEE_TOLERANCE_PERCENT,
    )
  } catch {
    return undefined
  }
}

export async function marketplaceSetPrice(payload: SetPricePayload, ctx: OperationContext): Promise<SetPriceResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, documentId, priceCredits} = payload

  if (priceCredits != null && (priceCredits < 0n || priceCredits > MARKETPLACE_MAX_PRICE_CREDITS)) {
    throw new OperationError('Invalid listing price', 'internal')
  }

  ctx.progress('fetching', 0, 0)
  const domain = await fetchDomainById(ctx, documentId)
  if (domain.ownerId.base58() !== identifier) {
    throw new OperationError('This identity does not own that username', 'internal')
  }

  const [balance, currentNonce, actionFeeAgreement] = await Promise.all([
    sdk.identities.getIdentityBalance(identifier),
    sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID),
    resolveFeeAgreement(ctx, 'updatePrice'),
  ])
  if (balance < MARKETPLACE_MIN_FEE_RESERVE_CREDITS) {
    throw new OperationError('Insufficient identity credits to cover the network fee', 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(
    sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH',
  )

  const targetPrice = priceCredits ?? 0n
  const st = sdk.documents.createStateTransition(domain, 'updatePrice', {
    identityContractNonce: currentNonce + 1n,
    price: targetPrice,
    actionFeeAgreement,
  })
  ctx.progress('signing', 0, 0)
  applySignature(st, privateKey, publicKey)

  const stHash = await broadcast(sdk, st, ctx)
  const updated = domainToMarketplaceName(domain)
  return {
    stHash,
    name: {
      ...updated,
      priceCredits: targetPrice > 0n ? targetPrice : null,
      updatedAtMs: Date.now(),
    },
  }
}

export async function marketplacePurchase(payload: PurchasePayload, ctx: OperationContext): Promise<PurchaseResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, documentId, priceCredits} = payload

  if (priceCredits <= 0n || priceCredits > MARKETPLACE_MAX_PRICE_CREDITS) {
    throw new OperationError('Invalid purchase price', 'internal')
  }

  ctx.progress('fetching', 0, 0)
  const domain = await fetchDomainById(ctx, documentId)
  const current = domainToMarketplaceName(domain)
  if (current.ownerId === identifier) {
    throw new OperationError('This identity already owns that username', 'internal')
  }
  if (current.priceCredits != null && current.priceCredits !== priceCredits) {
    throw new OperationError('The username price changed on Dash Platform. Refresh and try again.', 'internal')
  }

  const requiredCredits = purchaseReserveCredits(priceCredits)
  const [balance, currentNonce, actionFeeAgreement] = await Promise.all([
    sdk.identities.getIdentityBalance(identifier),
    sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID),
    resolveFeeAgreement(ctx, 'purchase'),
  ])
  if (balance < requiredCredits) {
    throw new OperationError('Insufficient identity credits for price and fee reserve', 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(
    sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH',
  )

  // SDK's createStateTransition assigns batch.ownerId from document.ownerId (the seller);
  // purchase batches must be owned and signed by the buyer identity.
  const purchaseTransition = new DocumentPurchaseTransitionWASM(
    domain,
    currentNonce + 1n,
    priceCredits,
    undefined,
    actionFeeAgreement,
  ).toDocumentTransition()
  const batch = BatchTransitionWASM.fromV1BatchedTransitions(
    [new BatchedTransitionWASM(purchaseTransition)],
    new IdentifierWASM(identifier),
    1,
  )
  const st = batch.toStateTransition()

  ctx.progress('signing', 0, 0)
  applySignature(st, privateKey, publicKey)

  const stHash = await broadcast(sdk, st, ctx)
  const now = Date.now()
  return {
    stHash,
    name: {
      ...current,
      ownerId: identifier,
      priceCredits: null,
      updatedAtMs: now,
      transferredAtMs: now,
    },
  }
}

export async function marketplaceTransfer(payload: TransferPayload, ctx: OperationContext): Promise<TransferResult> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, documentId, recipientIdentityId} = payload

  if (!validateBase58Identifier(recipientIdentityId)) {
    throw new OperationError('Invalid recipient identity ID', 'internal')
  }
  if (recipientIdentityId === identifier) {
    throw new OperationError('Cannot transfer a username to the same identity', 'internal')
  }

  ctx.progress('fetching', 0, 0)
  const [domain, recipientIdentity] = await Promise.all([
    fetchDomainById(ctx, documentId),
    sdk.identities.getIdentityByIdentifier(recipientIdentityId).catch(() => null),
  ])
  if (domain.ownerId.base58() !== identifier) {
    throw new OperationError('This identity does not own that username', 'internal')
  }
  if (recipientIdentity == null) {
    throw new OperationError('Recipient identity was not found on Dash Platform', 'internal')
  }

  const [balance, currentNonce, actionFeeAgreement] = await Promise.all([
    sdk.identities.getIdentityBalance(identifier),
    sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID),
    resolveFeeAgreement(ctx, 'transfer'),
  ])
  if (balance < MARKETPLACE_MIN_FEE_RESERVE_CREDITS) {
    throw new OperationError('Insufficient identity credits to cover the network fee', 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(
    sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH',
  )

  const st = sdk.documents.createStateTransition(domain, 'transfer', {
    identityContractNonce: currentNonce + 1n,
    recipientId: recipientIdentityId,
    actionFeeAgreement,
  })
  ctx.progress('signing', 0, 0)
  applySignature(st, privateKey, publicKey)

  const stHash = await broadcast(sdk, st, ctx)
  const updated = domainToMarketplaceName(domain)
  const now = Date.now()
  return {
    stHash,
    name: {
      ...updated,
      ownerId: recipientIdentityId,
      priceCredits: null,
      updatedAtMs: now,
      transferredAtMs: now,
    },
  }
}
