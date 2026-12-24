import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {usernameDocumentFee} from '../fee'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {signingKey} from '../identity/signingKey'

type Payload = PlatformOperations['usernameTombstone']['payload']
type Result = PlatformOperations['usernameTombstone']['result']

export async function usernameTombstone(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label} = payload
  const name = `${label}.${DPNS_PARENT_DOMAIN}`

  const [cost, balance] = await Promise.all([
    usernameDocumentFee(ctx, 'usernameTombstone', label, identifier),
    sdk.identities.getIdentityBalance(identifier),
  ])
  if (balance < cost.feeCredits + (cost.fixedCredits ?? 0n)) {
    throw new OperationError(`The identity cannot afford to tombstone ${name}`, 'insufficientFunds')
  }

  const {privateKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  ctx.progress('broadcasting', 0, 0)
  await sdk.names.tombstoneName(name, identifier, privateKey)
}
