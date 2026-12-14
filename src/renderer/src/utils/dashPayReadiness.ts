import type { IdentityKeyBoundsDto, IdentityKeyDto, IdentityKeyRequestDto } from '@renderer/api/types'
import { DASHPAY_REQUIRED_KEYS, DASHPAY_SETUP_COPY, DASHPAY_SIGNING_KEY } from '@renderer/constants/dashPay'
import { IDENTITY_KEY_TYPE_ECDSA } from '@renderer/constants/identityKeys'
import { DashPayReadiness, DashPaySetupStep, SetupStepState } from '@renderer/enums/DashPay'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'
import type { DashPayReadinessInfo, SetupStepModel } from '@renderer/types/DashPay'
import { isIdentityKeyUsable } from './identities'

export function boundsSatisfy(actual: IdentityKeyBoundsDto | null, required: IdentityKeyBoundsDto | null): boolean {
  if (actual == null) return true
  if (required == null) return false
  return actual.contractId === required.contractId
    && (actual.documentType == null || actual.documentType === required.documentType)
}

function keySatisfies(key: IdentityKeyDto, request: IdentityKeyRequestDto, now: number = Date.now()): boolean {
  return isIdentityKeyUsable(key, now)
    && key.keyType.toUpperCase() === IDENTITY_KEY_TYPE_ECDSA
    && key.purpose.toUpperCase() === request.purpose
    && key.securityLevel.toUpperCase() === request.securityLevel
    && boundsSatisfy(key.contractBounds, request.contractBounds)
}

export function dashPayMissingKeys(keys: IdentityKeyDto[], now: number = Date.now()): IdentityKeyRequestDto[] {
  return DASHPAY_REQUIRED_KEYS.filter(required => !keys.some(key => keySatisfies(key, required, now)))
}

function readinessOf(missing: number, hasUsername: boolean): DashPayReadiness {
  if (missing > 0) return DashPayReadiness.NeedsKeys
  return hasUsername ? DashPayReadiness.Ready : DashPayReadiness.NoUsername
}

export function dashPayReadiness(identity: Pick<IdentityApiDto, 'usernames' | 'keys'>, now: number = Date.now()): DashPayReadinessInfo {
  const missingKeys = dashPayMissingKeys(identity.keys, now)
  return {
    readiness: readinessOf(missingKeys.length, identity.usernames.length > 0),
    canSend: missingKeys.length === 0,
    canRegister: identity.keys.some(key => keySatisfies(key, DASHPAY_SIGNING_KEY, now)),
    missingKeys,
  }
}

export function setupSteps(
  identity: IdentityApiDto | null,
  readiness: DashPayReadinessInfo | null,
  votingUsername?: string,
): SetupStepModel[] {
  if (identity == null || readiness == null) {
    return [
      { step: DashPaySetupStep.Identity, state: SetupStepState.Todo, caption: DASHPAY_SETUP_COPY.noIdentity },
      { step: DashPaySetupStep.Username, state: SetupStepState.Todo, caption: DASHPAY_SETUP_COPY.afterIdentity },
      { step: DashPaySetupStep.Keys, state: SetupStepState.Todo, caption: DASHPAY_SETUP_COPY.afterIdentity },
    ]
  }
  const username = identity.usernames[0]
  const usernameState = username != null ? SetupStepState.Done
    : votingUsername != null ? SetupStepState.Voting : SetupStepState.Todo
  return [
    {
      step: DashPaySetupStep.Identity,
      state: identity.balance.amount === 0n ? SetupStepState.Warning : SetupStepState.Done,
      caption: identity.identifier,
    },
    {
      step: DashPaySetupStep.Username,
      state: usernameState,
      caption: username ?? votingUsername ?? DASHPAY_SETUP_COPY.usernameTodo,
    },
    {
      step: DashPaySetupStep.Keys,
      state: readiness.missingKeys.length === 0 ? SetupStepState.Done : SetupStepState.Todo,
      caption: readiness.missingKeys.length === 0 ? DASHPAY_SETUP_COPY.keysDone : DASHPAY_SETUP_COPY.keysTodo,
    },
  ]
}
