import { AssetLockFundingPhase } from '../enums/AssetLockFundingPhase'
import { IDENTITY_REGISTRATION_MIN_DUFFS } from '../constants'
import type { FiatHintFormatter } from '../types/AmountInput'
import { formatDashAmountWithFiat } from './amountInput'

export function identityRegistrationAmountError(
  amount: string,
  amountDuffs: bigint,
  maxDuffs: bigint | null,
  fiatHint?: FiatHintFormatter | null,
): string | null {
  if (amount.length === 0) return null
  if (!/^(?:\d+(?:\.\d{0,8})?|\.\d{1,8})$/.test(amount)) return 'Enter a valid Dash amount with up to 8 decimal places.'
  if (amountDuffs < IDENTITY_REGISTRATION_MIN_DUFFS) {
    return `Minimum identity funding is ${formatDashAmountWithFiat(IDENTITY_REGISTRATION_MIN_DUFFS, fiatHint)}.`
  }

  // Null until the quote that priced the selection lands.
  if (maxDuffs !== null && amountDuffs > maxDuffs) {
    return `Max available is ${formatDashAmountWithFiat(maxDuffs, fiatHint)} after fees.`
  }

  return null
}

export function isUnfinishedAssetLockFunding(phase: AssetLockFundingPhase): boolean {
  return phase === AssetLockFundingPhase.Resumable
    || phase === AssetLockFundingPhase.Building
    || phase === AssetLockFundingPhase.BroadcastingL1
    || phase === AssetLockFundingPhase.WaitingChainLock
    || phase === AssetLockFundingPhase.BroadcastingST
}
