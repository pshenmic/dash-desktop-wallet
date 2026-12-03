import {PlatformOperations} from '../../types/messages'
import {OperationContext} from '../types'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {signingKey} from '../identity/signingKey'

type Payload = PlatformOperations['usernameTombstone']['payload']
type Result = PlatformOperations['usernameTombstone']['result']

export async function usernameTombstone(payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk, network} = ctx
  const {seed, identifier, identityIndex, label} = payload
  const name = `${label}.${DPNS_PARENT_DOMAIN}`

  const {privateKey} = await signingKey(sdk, seed, network, identifier, identityIndex, 'AUTHENTICATION', 'HIGH')
  ctx.progress('broadcasting', 0, 0)
  await sdk.names.tombstoneName(name, identifier, privateKey)
}
