import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {usernameDocumentFee} from '../fee'
import {applySignature, signingKey} from '../identity/signingKey'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {findDomain} from './domain'

type Payload = PlatformOperations['usernameDelist']['payload']
type Result = PlatformOperations['usernameDelist']['result']

// The protocol clears a listing's price on purchase or transfer only, so an
// owner takes a name off sale by transferring it to itself.
export async function usernameDelist(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label} = payload

  const domain = await findDomain(sdk, label)
  if (domain == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not registered`, 'internal')
  }
  if (domain.ownerId.base58() !== identifier) {
    throw new OperationError('Identity does not own this DPNS name', 'internal')
  }
  if (domain.properties['$price'] == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not listed for sale`, 'internal')
  }

  const [cost, balance] = await Promise.all([
    usernameDocumentFee(ctx, 'usernameDelist', label, identifier),
    sdk.identities.getIdentityBalance(identifier),
  ])
  if (balance < cost.feeCredits + (cost.fixedCredits ?? 0n)) {
    throw new OperationError(`The identity cannot afford to remove ${label}.${DPNS_PARENT_DOMAIN} from sale`, 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  const nonce = await sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID) + 1n
  ctx.progress('signing', 0, 0)
  const st = sdk.documents.createStateTransition(domain, 'transfer', {
    identityContractNonce: nonce,
    recipientId: identifier,
  })
  applySignature(st, privateKey, publicKey)
  await broadcast(sdk, st, ctx)
}
