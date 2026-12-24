import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'

type InspectPayload = PlatformOperations['dashPayInvitationInspect']['payload']
type InspectResult = PlatformOperations['dashPayInvitationInspect']['result']
type ClaimPayload = PlatformOperations['dashPayInvitationClaim']['payload']
type ClaimResult = PlatformOperations['dashPayInvitationClaim']['result']

export async function dashPayInvitationInspect({inviterId, privateKeyHashHex}: InspectPayload, {sdk}: OperationContext): Promise<InspectResult> {
  let inviterUsername: string | null = null
  if (inviterId != null) {
    try {
      const docs = await sdk.documents.query(
        DPNS_DATA_CONTRACT_ID,
        'domain',
        [['$ownerId', '==', inviterId]],
        undefined,
        1,
      )
      const props = docs[0]?.properties as {label?: unknown; parentDomainName?: unknown} | undefined
      if (typeof props?.label === 'string') {
        const parent = typeof props.parentDomainName === 'string' ? props.parentDomainName : 'dash'
        inviterUsername = `${props.label}.${parent}`
      }
    } catch {
      inviterUsername = null
    }
  }

  let claimed = false
  if (privateKeyHashHex != null) {
    try {
      const existing = await sdk.identities.getIdentityByPublicKeyHash(privateKeyHashHex)
      claimed = existing != null
    } catch {
      claimed = false
    }
  }

  return {claimed, inviterUsername}
}

export async function dashPayInvitationClaim(_payload: ClaimPayload, _ctx: OperationContext): Promise<ClaimResult> {
  throw new OperationError(
    'Invitation claiming requires a verified Core InstantSend/ChainLock asset lock proof for the invitation funding transaction',
    'internal',
  )
}
