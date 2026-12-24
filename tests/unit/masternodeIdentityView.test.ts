import { describe, expect, it } from 'vitest'
import type { IdentityKeyDto, MasternodeIdentityInfoDto } from '@renderer/api/types'
import { MASTERNODE_WITHDRAWAL_COPY } from '@renderer/constants/identities'
import { IdentityKeyPurpose, IdentityKeySecurityLevel } from '@renderer/enums/IdentityKeys'
import { formatFiatLimitHint } from '@renderer/utils/amountInput'
import {
  canWithdrawMasternodeIdentity,
  groupMasternodeIdentities,
  hasActiveTransferKey,
  MASTERNODE_MIN_WITHDRAWAL_CREDITS,
  masternodeIdentitiesTabHref,
  masternodeIdentityHref,
  masternodeWithdrawDisabledReason,
  matchesMasternodeIdentityQuery,
  validateMasternodeWithdrawal,
} from '@renderer/utils/masternodeIdentityView'

function makeEntry(overrides: Partial<MasternodeIdentityInfoDto> = {}): MasternodeIdentityInfoDto {
  return {
    proTxHash: 'aa'.repeat(32),
    role: 'owner',
    identifier: 'id1234567890abcdef',
    usernames: ['alice.dash'],
    keys: [],
    balance: { amount: 1_000_000n, usdAmount: '0.01' },
    ...overrides,
  }
}

function makeKey(overrides: Partial<IdentityKeyDto> = {}): IdentityKeyDto {
  return {
    keyId: 0,
    keyType: 'ECDSA_HASH160',
    purpose: IdentityKeyPurpose.Transfer,
    securityLevel: IdentityKeySecurityLevel.Critical,
    readOnly: false,
    disabledAt: null,
    data: 'abcd',
    contractBounds: null,
    ...overrides,
  }
}

const SAMPLE_TESTNET_ADDR = 'yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt'

describe('masternodeIdentityView', () => {
  it('groups duplicate identity identifiers, strips usernames, and preserves all ProTxHash and role bindings', () => {
    const ownerEntry = makeEntry({ proTxHash: '11'.repeat(32), role: 'owner' })
    const voterEntry = makeEntry({ proTxHash: '22'.repeat(32), role: 'voter', usernames: ['mn-voter.dash'] })
    const distinct = makeEntry({ identifier: 'otherId999', proTxHash: '33'.repeat(32), role: 'voter', usernames: [] })

    const views = groupMasternodeIdentities([ownerEntry, voterEntry, ownerEntry, distinct])
    expect(views).toHaveLength(2)
    expect(views[0].identity.identifier).toBe('id1234567890abcdef')
    expect(views[0].identity.usernames).toEqual([])
    expect(views[0].identity.identityIndex).toBe(-1)
    expect(views[0].bindings).toEqual([
      { proTxHash: '11'.repeat(32), role: 'owner' },
      { proTxHash: '22'.repeat(32), role: 'voter' },
    ])
    expect(views[1].bindings).toEqual([{ proTxHash: '33'.repeat(32), role: 'voter' }])
  })

  it('builds detail and back navigation URLs scoped to masternode identities', () => {
    expect(masternodeIdentityHref('id123')).toBe('/identities/id123?source=masternode')
    expect(masternodeIdentitiesTabHref()).toBe('/identities?tab=masternode-identities')
  })

  it('filters masternode identities by identifier, role label, and ProTxHash only', () => {
    const [view] = groupMasternodeIdentities([makeEntry({ proTxHash: 'cafe'.repeat(16), role: 'voter' })])
    expect(matchesMasternodeIdentityQuery(view, 'id1234')).toBe(true)
    expect(matchesMasternodeIdentityQuery(view, 'cafecafe')).toBe(true)
    expect(matchesMasternodeIdentityQuery(view, 'Voting')).toBe(true)
    expect(matchesMasternodeIdentityQuery(view, 'alice')).toBe(false)
    expect(matchesMasternodeIdentityQuery(view, 'nonexistent')).toBe(false)
  })

  it('detects active Transfer keys and computes withdraw disabled reason from balance', () => {
    expect(hasActiveTransferKey({ keys: [] })).toBe(false)
    expect(hasActiveTransferKey({ keys: [makeKey({ purpose: IdentityKeyPurpose.Authentication })] })).toBe(false)
    expect(hasActiveTransferKey({ keys: [makeKey({ disabledAt: 1700000000 })] })).toBe(false)
    expect(hasActiveTransferKey({ keys: [makeKey({ disabledAt: null })] })).toBe(true)

    expect(masternodeWithdrawDisabledReason({ balance: { amount: 0n, usdAmount: '0' } })).toBe(
      MASTERNODE_WITHDRAWAL_COPY.zeroBalanceHint,
    )
    expect(masternodeWithdrawDisabledReason({ balance: { amount: MASTERNODE_MIN_WITHDRAWAL_CREDITS - 1n, usdAmount: '0' } })).toBe(
      'Balance is below the minimum withdrawal (0.000001 Dash)',
    )
    expect(masternodeWithdrawDisabledReason({ balance: { amount: MASTERNODE_MIN_WITHDRAWAL_CREDITS, usdAmount: '0' } })).toBeNull()
  })

  it('allows masternode withdrawal only when bound as owner with an active Transfer key', () => {
    const activeTransfer = makeKey({ disabledAt: null })
    const disabledTransfer = makeKey({ disabledAt: 1700000000 })
    const authOnly = makeKey({ purpose: IdentityKeyPurpose.Authentication })

    const [ownerWithTransfer] = groupMasternodeIdentities([
      makeEntry({ role: 'owner', keys: [activeTransfer] }),
    ])
    expect(canWithdrawMasternodeIdentity(ownerWithTransfer)).toBe(true)

    const [voterOnlyWithTransfer] = groupMasternodeIdentities([
      makeEntry({ role: 'voter', keys: [activeTransfer] }),
    ])
    expect(canWithdrawMasternodeIdentity(voterOnlyWithTransfer)).toBe(false)

    const [ownerWithoutActiveTransfer] = groupMasternodeIdentities([
      makeEntry({ role: 'owner', keys: [disabledTransfer, authOnly] }),
    ])
    expect(canWithdrawMasternodeIdentity(ownerWithoutActiveTransfer)).toBe(false)

    const [combinedOwnerAndVoter] = groupMasternodeIdentities([
      makeEntry({ proTxHash: '11'.repeat(32), role: 'voter', keys: [activeTransfer] }),
      makeEntry({ proTxHash: '22'.repeat(32), role: 'owner', keys: [activeTransfer] }),
    ])
    expect(canWithdrawMasternodeIdentity(combinedOwnerAndVoter)).toBe(true)
  })

  it('validates withdrawal address, amount decimals, minimum, fee headroom, and max withdrawable amount', () => {
    const balanceCredits = 100_000_000_000n // 1 Dash
    const feeCredits = 500_000n // 0.000005 Dash

    const valid = validateMasternodeWithdrawal({
      toAddress: ` ${SAMPLE_TESTNET_ADDR} `,
      amountText: '0.5',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
    })
    expect(valid.trimmedTo).toBe(SAMPLE_TESTNET_ADDR)
    expect(valid.destinationValid).toBe(true)
    expect(valid.amountDuffs).toBe(50_000_000n)
    expect(valid.amountCredits).toBe(50_000_000_000n)
    expect(valid.maxWithdrawableDuffs).toBe(99_999_500n)
    expect(valid.totalDebitCredits).toBe(50_000_500_000n)
    expect(valid.addressError).toBeNull()
    expect(valid.amountError).toBeNull()
    expect(valid.canContinue).toBe(true)

    const badAddress = validateMasternodeWithdrawal({
      toAddress: 'not-an-address',
      amountText: '0.5',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
    })
    expect(badAddress.addressError).toBe(MASTERNODE_WITHDRAWAL_COPY.invalidAddressError)
    expect(badAddress.canContinue).toBe(false)

    const tooManyDecimals = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '0.123456789',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
    })
    expect(tooManyDecimals.amountError).toBe(MASTERNODE_WITHDRAWAL_COPY.tooManyDecimalsError)
    expect(tooManyDecimals.canContinue).toBe(false)

    const belowMin = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '0.0000005',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
    })
    expect(belowMin.amountError).toBe('Minimum withdrawal is 0.000001 Dash')
    expect(belowMin.canContinue).toBe(false)

    const exceedsAfterFee = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '1',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
    })
    expect(exceedsAfterFee.amountError).toBe(MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceError)
    expect(exceedsAfterFee.canContinue).toBe(false)

    const pendingFee = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '0.5',
      balanceCredits,
      feeCredits: null,
      feeLoading: true,
      feeErr: null,
      network: 'testnet',
    })
    expect(pendingFee.canContinue).toBe(false)
  })

  it('appends fiat hints to minimum and balance-exceeded errors when fiatHint is provided', () => {
    const balanceCredits = 100_000_000_000n // 1 Dash
    const feeCredits = 500_000n // 0.000005 Dash
    const hint = (duffs: bigint): string => formatFiatLimitHint(duffs, 25, 'usd')

    const belowMinWithNull = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '0.0000005',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
      fiatHint: null,
    })
    expect(belowMinWithNull.amountError).toBe('Minimum withdrawal is 0.000001 Dash')

    const belowMinWithHint = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '0.0000005',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
      fiatHint: hint,
    })
    expect(belowMinWithHint.amountError).toBe('Minimum withdrawal is 0.000001 Dash (< $0.01)')

    const exceedsWithFeeHint = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '1',
      balanceCredits,
      feeCredits,
      feeLoading: false,
      feeErr: null,
      network: 'testnet',
      fiatHint: hint,
    })
    expect(exceedsWithFeeHint.amountError).toBe(
      `${MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceError} — max 0.999995 Dash (~ $25.00)`,
    )

    const exceedsWithoutFeeHint = validateMasternodeWithdrawal({
      toAddress: SAMPLE_TESTNET_ADDR,
      amountText: '2',
      balanceCredits,
      feeCredits: null,
      feeLoading: true,
      feeErr: null,
      network: 'testnet',
      fiatHint: hint,
    })
    expect(exceedsWithoutFeeHint.amountError).toBe(
      `${MASTERNODE_WITHDRAWAL_COPY.exceedsBalanceError} — max 1 Dash (~ $25.00)`,
    )
  })
})
