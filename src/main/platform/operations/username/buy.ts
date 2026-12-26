import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {
  BatchTransitionWASM,
  BatchedTransitionWASM,
  DocumentPurchaseTransitionWASM,
  IdentifierWASM,
} from 'pshenmic-dpp'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {usernameDocumentFee} from '../fee'
import {applySignature, signingKey} from '../identity/signingKey'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {findDomain} from './domain'
import {usernameStatus} from './status'

type Payload = PlatformOperations['usernameBuy']['payload']
type Result = PlatformOperations['usernameBuy']['result']

export async function usernameBuy(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label} = payload

  const domain = await findDomain(sdk, label)
  if (domain == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not registered`, 'internal')
  }
  if (domain.ownerId.base58() === identifier) {
    throw new OperationError('An identity cannot buy its own DPNS name', 'internal')
  }
  const listedPrice = domain.properties['$price']
  if (listedPrice == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not listed for sale`, 'internal')
  }
  const price = BigInt(listedPrice)
  if (price <= 0n) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is listed at 0 credits and cannot be purchased`, 'internal')
  }

  const [cost, balance] = await Promise.all([
    usernameDocumentFee(ctx, 'usernameBuy', label, identifier),
    sdk.identities.getIdentityBalance(identifier),
  ])
  if (balance < price + cost.feeCredits + (cost.fixedCredits ?? 0n)) {
    throw new OperationError('The identity cannot afford to buy this name', 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  const nonce = await sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID) + 1n
  ctx.progress('signing', 0, 0)
  const purchase = new DocumentPurchaseTransitionWASM(domain, nonce, price)
  const batch = BatchTransitionWASM.fromV1BatchedTransitions(
    [new BatchedTransitionWASM(purchase.toDocumentTransition())],
    new IdentifierWASM(identifier),
    0,
  )
  const st = batch.toStateTransition()
  applySignature(st, privateKey, publicKey)
  await broadcast(sdk, st, ctx)

  return usernameStatus({identifier, label}, ctx)
}
