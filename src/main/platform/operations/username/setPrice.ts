import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {usernameDocumentFee} from '../fee'
import {applySignature, signingKey} from '../identity/signingKey'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {findDomain} from './domain'

type Payload = PlatformOperations['usernameSetPrice']['payload']
type Result = PlatformOperations['usernameSetPrice']['result']

export async function usernameSetPrice(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label, price} = payload
  if (price <= 0n) {
    throw new OperationError('Price must be at least 1 credit', 'internal')
  }

  const domain = await findDomain(sdk, label)
  if (domain == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not registered`, 'internal')
  }
  if (domain.ownerId.base58() !== identifier) {
    throw new OperationError('Identity does not own this DPNS name', 'internal')
  }

  const [cost, balance] = await Promise.all([
    usernameDocumentFee(ctx, 'usernameSetPrice', label, identifier),
    sdk.identities.getIdentityBalance(identifier),
  ])
  if (balance < cost.feeCredits + (cost.fixedCredits ?? 0n)) {
    throw new OperationError(`The identity cannot afford to list ${label}.${DPNS_PARENT_DOMAIN}`, 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  const nonce = await sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID) + 1n
  ctx.progress('signing', 0, 0)
  const st = sdk.documents.createStateTransition(domain, 'updatePrice', {identityContractNonce: nonce, price})
  applySignature(st, privateKey, publicKey)
  await broadcast(sdk, st, ctx)
}
