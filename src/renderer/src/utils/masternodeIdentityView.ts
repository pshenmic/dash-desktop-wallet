import type { MasternodeIdentityInfoDto } from '@renderer/api/types'
import { IDENTITIES_ROUTES, IDENTITIES_TABS, MASTERNODE_IDENTITIES_COPY, MASTERNODE_WITHDRAWAL_COPY } from '@renderer/constants/identities'
import { IdentityKeyPurpose } from '@renderer/enums/IdentityKeys'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import type { IdentityApiDto } from '@renderer/hooks/useIdentities'
import type {
  MasternodeIdentityView,
  MasternodeWithdrawalValidation,
  MasternodeWithdrawalValidationInput,
} from '@renderer/types/Identities'
import { isValidDashAddress } from './address'
import { formatCreditsDashWithFiat, formatDashAmountWithFiat } from './amountInput'
import { creditsToDash, creditsToDuffs, dashToDuffs, duffsToCredits } from './balance'
import { matchesIdentityQuery } from './dpnsLabel'
import { identityHref, isIdentityKeyActive } from './identities'
import { operationInfo } from './transferMatrix'

export const MASTERNODE_MIN_WITHDRAWAL_CREDITS = operationInfo(TransferOperation.IdentityWithdrawal).minCredits ?? 100_000n

const AMOUNT_DECIMAL_PATTERN = /^(?:\d+\.?\d*|\.\d+)$/

export function groupMasternodeIdentities(entries: MasternodeIdentityInfoDto[]): MasternodeIdentityView[] {
  const byIdentifier = new Map<string, MasternodeIdentityView>()
  for (const entry of entries) {
    const existing = byIdentifier.get(entry.identifier)
    if (existing == null) {
      byIdentifier.set(entry.identifier, {
        identity: {
          identityIndex: -1,
          identifier: entry.identifier,
          usernames: [],
          keys: [...entry.keys],
          balance: entry.balance,
          derivationPath: '',
          assetLockTxid: null,
        },
        bindings: [{ proTxHash: entry.proTxHash, role: entry.role }],
      })
      continue
    }

    const hasBinding = existing.bindings.some(
      binding => binding.proTxHash === entry.proTxHash && binding.role === entry.role,
    )
    if (!hasBinding) {
      existing.bindings.push({ proTxHash: entry.proTxHash, role: entry.role })
    }
    if (existing.identity.keys.length === 0 && entry.keys.length > 0) {
      existing.identity.keys = [...entry.keys]
    }
    if (entry.balance.amount > existing.identity.balance.amount) {
      existing.identity.balance = entry.balance
    }
  }
  return Array.from(byIdentifier.values())
}

export function masternodeIdentityHref(identifier: string): string {
  return `${identityHref(identifier)}?${IDENTITIES_TABS.sourceParam}=${IDENTITIES_TABS.masternodeSource}`
}

export function masternodeIdentitiesTabHref(): string {
  return `${IDENTITIES_ROUTES.root}?${IDENTITIES_TABS.param}=${IDENTITIES_TABS.masternodeIdentities}`
}

export function matchesMasternodeIdentityQuery(
  view: MasternodeIdentityView,
  query: string,
): boolean {
  if (matchesIdentityQuery(view.identity.identifier, [], query)) {
    return true
  }
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return view.bindings.some(binding => (
    binding.proTxHash.toLowerCase().includes(needle)
    || MASTERNODE_IDENTITIES_COPY.roleLabels[binding.role].toLowerCase().includes(needle)
  ))
}

export function hasActiveTransferKey(identity: Pick<IdentityApiDto, 'keys'>): boolean {
  return identity.keys.some(key => key.purpose === IdentityKeyPurpose.Transfer && isIdentityKeyActive(key))
}

export function canWithdrawMasternodeIdentity(view: MasternodeIdentityView): boolean {
  return view.bindings.some(binding => binding.role === 'owner') && hasActiveTransferKey(view.identity)
}

export function masternodeWithdrawDisabledReason(
  identity: Pick<IdentityApiDto, 'balance'>,
  minCredits: bigint = MASTERNODE_MIN_WITHDRAWAL_CREDITS,
): string | null {
  if (identity.balance.amount <= 0n) {
    return MASTERNODE_WITHDRAWAL_COPY.zeroBalanceHint
  }
  if (identity.balance.amount < minCredits) {
    return MASTERNODE_WITHDRAWAL_COPY.belowMinBalanceHint.replace('{min}', creditsToDash(minCredits))
  }
  return null
}

/** Validate destination Core address, withdrawal amount, fee headroom, and Max value. */
export function validateMasternodeWithdrawal({
  toAddress,
  amountText,
  balanceCredits,
  feeCredits,
  feeLoading,
  feeErr,
  network,
  minCredits = MASTERNODE_MIN_WITHDRAWAL_CREDITS,
  fiatHint = null,
}: MasternodeWithdrawalValidationInput): MasternodeWithdrawalValidation {
  const trimmedTo = toAddress.trim()
  const destinationValid = trimmedTo !== '' && isValidDashAddress(trimmedTo, network ?? undefined)
  const addressError = trimmedTo !== '' && !destinationValid ? MASTERNODE_WITHDRAWAL_COPY.invalidAddressError : null

  const trimmedAmount = amountText.trim()
  let amountDuffs = 0n
  let amountCredits = 0n
  let amountError: string | null = null

  if (trimmedAmount !== '') {
    if (!AMOUNT_DECIMAL_PATTERN.test(trimmedAmount)) {
      amountError = MASTERNODE_WITHDRAWAL_COPY.invalidAmountError
    } else {
      const [, frac = ''] = trimmedAmount.split('.')
      if (frac.length > 8) {
        amountError = MASTERNODE_WITHDRAWAL_COPY.tooManyDecimalsError
      } else {
        amountDuffs = dashToDuffs(trimmedAmount)
        amountCredits = duffsToCredits(amountDuffs)
        if (amountDuffs <= 0n) {
          amountError = MASTERNODE_WITHDRAWAL_COPY.invalidAmountError
        }
      }
    }
  }

  const maxWithdrawableCredits = feeCredits != null && balanceCredits > feeCredits
    ? balanceCredits - feeCredits
    : 0n
  const maxWithdrawableDuffs = creditsToDuffs(maxWithdrawableCredits)

  if (amountError == null && trimmedAmount !== '') {
    if (amountCredits < minCredits) {
      const base = MASTERNODE_WITHDRAWAL_COPY.belowMinAmountError.replace('{min}', creditsToDash(minCredits))
      amountError = fiatHint != null ? `${base} (${fiatHint(creditsToDuffs(minCredits))})` : base
    } else if (feeCredits != null && amountCredits + feeCredits > balanceCredits) {
      const base = MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceError
      amountError = fiatHint != null
        ? `${base} — ${MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceMaxHint.replace('{max}', formatDashAmountWithFiat(maxWithdrawableDuffs, fiatHint))}`
        : base
    } else if (feeCredits == null && amountCredits > balanceCredits) {
      const base = MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceError
      amountError = fiatHint != null
        ? `${base} — ${MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceMaxHint.replace('{max}', formatCreditsDashWithFiat(balanceCredits, fiatHint))}`
        : base
    }
  }

  const totalDebitCredits = amountCredits + (feeCredits ?? 0n)
  const canContinue =
    destinationValid
    && addressError == null
    && amountError == null
    && amountCredits >= minCredits
    && feeCredits != null
    && !feeLoading
    && feeErr == null
    && totalDebitCredits <= balanceCredits

  return {
    trimmedTo,
    destinationValid,
    amountDuffs,
    amountCredits,
    maxWithdrawableCredits,
    maxWithdrawableDuffs,
    totalDebitCredits,
    addressError,
    amountError,
    canContinue,
  }
}
