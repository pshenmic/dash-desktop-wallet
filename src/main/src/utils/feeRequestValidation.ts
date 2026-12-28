import {FeeOperation, FeeParams} from '../../platform/types/messages'
import {FEE_OPERATIONS} from '../constants/credits'
import {PreviewParams} from '../types/TransactionPreview'
import {requireAutomaticSelection} from './coinSelection'
import {requireAutomaticInputs, requireRecipients} from './platformTransfer'
import {coreRecipients, platformRecipients} from './transactionPreview'
import {requireCoreRecipients} from './transferInputs'

export function requireFeeOperation(operation: unknown): FeeOperation {
  if (typeof operation !== 'string' || !(FEE_OPERATIONS as readonly string[]).includes(operation)) {
    throw new Error(`Unknown fee operation: ${JSON.stringify(operation)}`)
  }
  return operation as FeeOperation
}

export function validateEstimateFeeRequest(operation: FeeOperation, params: FeeParams): void {
  switch (operation) {
    case 'coreSend':
    case 'assetLockFunding':
    case 'assetLockShield':
    case 'identityRegister':
    case 'identityTopUpL1':
      requireAutomaticInputs(params.platformSource)
      break
    case 'shieldedTransfer':
    case 'unshield':
    case 'shieldedWithdrawal':
    case 'identityCreateFromShielded':
    case 'identityToAddress':
    case 'identityToIdentity':
    case 'identityWithdrawal':
    case 'usernameRegister':
    case 'usernameDelete':
    case 'usernameTombstone':
    case 'usernameSetPrice':
    case 'usernameDelist':
    case 'usernameTransfer':
    case 'usernameBuy':
    case 'dashPayContactRequest':
    case 'identityUpdateKeys':
      requireAutomaticSelection(params.coreSource)
      requireAutomaticInputs(params.platformSource)
      break
    case 'addressFundsTransfer':
    case 'addressWithdrawal':
    case 'identityCreate':
    case 'identityTopUp':
    case 'shield':
      requireAutomaticSelection(params.coreSource)
      break
  }
}

export function validatePreviewTransactionRequest(operation: FeeOperation, params: PreviewParams): void {
  if (!Array.isArray(params.recipients) || params.recipients.length === 0) {
    throw new Error('A preview needs the recipients the send would pay')
  }
  switch (operation) {
    case 'coreSend':
      requireAutomaticInputs(params.platformSource)
      requireCoreRecipients(coreRecipients(params.recipients))
      break
    case 'assetLockFunding':
    case 'assetLockShield':
    case 'identityRegister':
    case 'identityTopUpL1':
      requireAutomaticInputs(params.platformSource)
      break
    case 'shieldedTransfer':
    case 'unshield':
    case 'shieldedWithdrawal':
    case 'identityCreateFromShielded':
      requireAutomaticSelection(params.coreSource)
      requireAutomaticInputs(params.platformSource)
      break
    case 'addressFundsTransfer':
      requireAutomaticSelection(params.coreSource)
      requireRecipients(platformRecipients(params.recipients))
      break
    case 'addressWithdrawal':
    case 'identityCreate':
    case 'identityTopUp':
      requireAutomaticSelection(params.coreSource)
      break
    case 'identityToAddress':
    case 'identityToIdentity':
    case 'identityWithdrawal': {
      requireAutomaticSelection(params.coreSource)
      requireAutomaticInputs(params.platformSource)
      const identifier = params.identityId
      if (identifier == null || identifier.length === 0) {
        throw new Error(`${operation} needs the identity that funds it`)
      }
      break
    }
    case 'shield':
      requireAutomaticSelection(params.coreSource)
      if (params.amountCredits <= 0n) {
        throw new Error('Shield amount must be greater than zero')
      }
      break
    case 'usernameRegister':
    case 'usernameDelete':
    case 'usernameTombstone':
    case 'usernameSetPrice':
    case 'usernameDelist':
    case 'usernameTransfer':
    case 'usernameBuy':
    case 'dashPayContactRequest':
    case 'identityUpdateKeys':
      break
  }
}
