import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {IdentifierWASM} from 'pshenmic-dpp'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {broadcast} from '../broadcast'
import {usernameDocumentFee} from '../fee'
import {applySignature, signingKey} from '../identity/signingKey'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {findDomain} from './domain'
import {usernameStatus} from './status'

type Payload = PlatformOperations['usernameTransfer']['payload']
type Result = PlatformOperations['usernameTransfer']['result']

export async function usernameTransfer(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label, recipient} = payload

  let recipientId: string
  try {
    recipientId = new IdentifierWASM(recipient).base58()
  } catch {
    throw new OperationError('Recipient must be a valid identity identifier', 'internal')
  }

  const domain = await findDomain(sdk, label)
  if (domain == null) {
    throw new OperationError(`${label}.${DPNS_PARENT_DOMAIN} is not registered`, 'internal')
  }
  if (domain.ownerId.base58() !== identifier) {
    throw new OperationError('Identity does not own this DPNS name', 'internal')
  }

  const [cost, balance] = await Promise.all([
    usernameDocumentFee(ctx, 'usernameTransfer', label, identifier, recipientId),
    sdk.identities.getIdentityBalance(identifier),
  ])
  if (balance < cost.feeCredits + (cost.fixedCredits ?? 0n)) {
    throw new OperationError(`The identity cannot afford to transfer ${label}.${DPNS_PARENT_DOMAIN}`, 'insufficientFunds')
  }

  const {privateKey, publicKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  const nonce = await sdk.identities.getIdentityContractNonce(identifier, DPNS_DATA_CONTRACT_ID) + 1n
  ctx.progress('signing', 0, 0)
  const st = sdk.documents.createStateTransition(domain, 'transfer', {
    identityContractNonce: nonce,
    recipientId,
  })
  applySignature(st, privateKey, publicKey)
  await broadcast(sdk, st, ctx)

  return usernameStatus({identifier: recipientId, label}, ctx)
}
