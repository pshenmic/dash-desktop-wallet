import { AmountValidationParams } from '../api/types'
import { TransferOperation } from '../enums/TransferOperation'
import { SHIELDED_BALANCE_UNKNOWN_ERROR } from '../constants/sendPages'
import { formatDashAmountWithFiat } from './amountInput'
import { creditsToDuffs, duffsToCredits } from './balance'
import { isPoolIdentityDenomination, takesPlatformFeeFromLock } from './transferMatrix'

export function amountErrorFor(params: AmountValidationParams): string | null {
  const { isCoreOperation, amount, operation, amountDuffs, coreMaxDuffs, amountCredits, minCredits, availableCredits, feeCredits, maxPerTx, noteLimit, fiatHint } = params

  if (amount.length === 0) return null

  if (isCoreOperation) {
    if (amountDuffs <= 0n) return null
    if (coreMaxDuffs !== null && amountDuffs > coreMaxDuffs) return `Max sendable is ${formatDashAmountWithFiat(coreMaxDuffs, fiatHint)} after fees.`
    if (feeCredits !== null && operation !== null && takesPlatformFeeFromLock(operation) && duffsToCredits(amountDuffs) <= feeCredits) {
      return `Amount must exceed the ${formatDashAmountWithFiat(creditsToDuffs(feeCredits), fiatHint)} Platform fee taken out of it.`
    }
    return null
  }

  if (operation === TransferOperation.IdentityCreateFromShielded && !isPoolIdentityDenomination(amountCredits)) {
    return 'Pick one of the fixed denominations above.'
  }

  if (amountCredits < minCredits) return `Minimum is ${formatDashAmountWithFiat(creditsToDuffs(minCredits), fiatHint)}.`

  if (availableCredits === null) return SHIELDED_BALANCE_UNKNOWN_ERROR

  if (feeCredits === null) return null

  if (amountCredits + feeCredits > availableCredits) {
    return `Amount plus the ${formatDashAmountWithFiat(creditsToDuffs(feeCredits), fiatHint)} fee exceeds this balance.`
  }

  if (maxPerTx !== null && amountCredits > maxPerTx) {
    const reason = noteLimit === null ? 'network fee reserve' : `network fee + ${noteLimit}-note limit`
    return `Max per transaction right now is ${formatDashAmountWithFiat(creditsToDuffs(maxPerTx), fiatHint)} (${reason}).`
  }

  return null
}
