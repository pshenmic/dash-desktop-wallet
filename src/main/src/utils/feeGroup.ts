import type {FeeOperation} from '../../platform/types/messages'

export type FeeGroup = 'core' | 'assetLock' | 'shielded' | 'addressFunded' | 'identityFunded' | 'shield'

// Which pricing strategy an operation takes. The one source of this grouping for
// the API: it routes shielded quotes to the pool and loads platform candidates
// only for the groups that select over them.
export function feeGroup(operation: FeeOperation): FeeGroup {
  switch (operation) {
    case 'coreSend':
      return 'core'
    case 'assetLockFunding':
    case 'assetLockShield':
    case 'identityRegister':
    case 'identityTopUpL1':
      return 'assetLock'
    case 'shieldedTransfer':
    case 'unshield':
    case 'shieldedWithdrawal':
    case 'identityCreateFromShielded':
      return 'shielded'
    case 'addressFundsTransfer':
    case 'addressWithdrawal':
    case 'identityCreate':
    case 'identityTopUp':
      return 'addressFunded'
    case 'shield':
      return 'shield'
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
      return 'identityFunded'
  }
}
