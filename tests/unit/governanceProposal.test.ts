import {describe, expect, it} from 'vitest'
import {PrivateKey} from 'dash-core-sdk'
import {DUFFS_PER_DASH} from '../../src/main/src/constants/chain'
import {GOVERNANCE_PARAMS, PROPOSAL_FEE_DUFFS} from '../../src/main/src/constants/governance'
import {
  computeGovernanceClock,
  estimatedBlockTime,
  inMaturityWindow,
  nearestSuperblocks,
  superblockBudgetDuffs,
  upcomingSuperblocks,
} from '../../src/main/src/utils/governanceClock'
import {
  buildProposalCollateralScript,
  buildProposalDataJson,
  buildProposalGovObject,
  computeProposalEpochs,
  deriveProposalStatus,
  formatDashMoney,
  isProposalNameValid,
  isProposalPaymentAddressValid,
  isProposalUrlValid,
  proposalHasFullConfirmations,
  validateProposalDraft,
} from '../../src/main/src/utils/governanceProposal'
import {hash32Bytes} from 'dash-core-sdk/src/types/Governance/GovernanceObject.js'
import type {ProposalDraft} from '../../src/main/src/types/Governance'

const TESTNET_ADDR = 'yNPbcFfabtNmmxKdGwhHomdYfVs6gikbPf'
const MAINNET_ADDR = PrivateKey.fromBytes(new Uint8Array(32).fill(1), 'mainnet').getAddress()

const baseDraft: ProposalDraft = {
  name: 'my-proposal_1',
  url: 'https://dash.org/p',
  paymentAddress: TESTNET_ADDR,
  paymentAmountDuffs: 1_250_000_000n,
  paymentCount: 2,
  firstSuperblockHeight: 4248,
}

describe('governanceClock', () => {
  it('computes nearest superblocks matching Dash Core', () => {
    const mainnet = GOVERNANCE_PARAMS.mainnet
    const [last0, next0] = nearestSuperblocks(mainnet, 100)
    expect(last0).toBe(0)
    expect(next0 % mainnet.superblockCycle).toBe(0)
    expect(next0).toBeGreaterThanOrEqual(mainnet.superblockStartHeight)

    const [last, next] = nearestSuperblocks(mainnet, 2_400_000)
    expect(last).toBe(2_400_000 - (2_400_000 % 16_616))
    expect(next).toBe(last + 16_616)

    const testnet = GOVERNANCE_PARAMS.testnet
    expect(nearestSuperblocks(testnet, 4224)).toEqual([4224, 4248])
    expect(nearestSuperblocks(testnet, 4230)).toEqual([4224, 4248])
  })

  it('checks maturity window and ETA calculation', () => {
    const testnet = GOVERNANCE_PARAMS.testnet
    expect(inMaturityWindow(testnet, 4239)).toBe(false)
    expect(inMaturityWindow(testnet, 4240)).toBe(true)
    expect(estimatedBlockTime(4230, 1_000, 4248)).toBe(1_000 + Math.trunc((18 * 1_572) / 10))
  })

  it('computes upcoming superblocks and clock snapshot', () => {
    const upcoming = upcomingSuperblocks('testnet', 4230, 1_800_000_000, 3)
    expect(upcoming.map(s => s.height)).toEqual([4248, 4272, 4296])

    const clock = computeGovernanceClock('testnet', 4230, 1_800_000_000, 50_000_000n, 1)
    expect(clock.lastSuperblock).toBe(4224)
    expect(clock.nextSuperblock).toBe(4248)
    expect(clock.blocksToSuperblock).toBe(18)
    expect(clock.votingCutoffHeight).toBe(4240)
    expect(clock.votingOpen).toBe(true)
    expect(clock.cycleProgress).toBeCloseTo(6 / 24, 6)
    expect(clock.passingCount).toBe(1)
    expect(clock.committedDuffs).toBe(50_000_000n)
    expect(clock.availableDuffs).toBe(clock.budgetDuffs > 50_000_000n ? clock.budgetDuffs - 50_000_000n : 0n)
  })

  it('matches Dash Core V20 superblock budget formula on mainnet', () => {
    const height = 2_392_704
    expect(height % 16_616).toBe(0)
    let subsidy = 5n * DUFFS_PER_DASH
    for (let i = 210_240; i < height; i += 210_240) {
      subsidy -= subsidy / 14n
    }
    expect(superblockBudgetDuffs('mainnet', height)).toBe((subsidy / 5n) * 16_616n)
    expect(superblockBudgetDuffs('mainnet', height + 1)).toBe(0n)
  })
})

describe('governanceProposal', () => {
  it('formats DASH amounts with Core FormatMoney precision rules', () => {
    expect(formatDashMoney(100_000_000n)).toBe('1.00')
    expect(formatDashMoney(1_250_000_000n)).toBe('12.50')
    expect(formatDashMoney(12_345_678n)).toBe('0.12345678')
    expect(formatDashMoney(10n)).toBe('0.0000001')
    expect(formatDashMoney(0n)).toBe('0.00')
  })

  it('validates names, URLs, and network-scoped payment addresses', () => {
    expect(isProposalNameValid('my-prop_1')).toBe(true)
    expect(isProposalNameValid('UPPER')).toBe(true)
    expect(isProposalNameValid('')).toBe(false)
    expect(isProposalNameValid('has space')).toBe(false)
    expect(isProposalNameValid('a'.repeat(41))).toBe(false)

    expect(isProposalUrlValid('https://dash.org/p')).toBe(true)
    expect(isProposalUrlValid('http://x.y')).toBe(true)
    expect(isProposalUrlValid('ftp://dash.org')).toBe(false)
    expect(isProposalUrlValid('http:// x')).toBe(false)
    expect(isProposalUrlValid('http://[::1/x')).toBe(false)
    expect(isProposalUrlValid(`https://${'a'.repeat(250)}`)).toBe(false)

    expect(isProposalPaymentAddressValid(TESTNET_ADDR, 'testnet')).toBe(true)
    expect(isProposalPaymentAddressValid(MAINNET_ADDR, 'testnet')).toBe(false)
    expect(isProposalPaymentAddressValid(MAINNET_ADDR, 'mainnet')).toBe(true)
    expect(isProposalPaymentAddressValid(`${TESTNET_ADDR} `, 'testnet')).toBe(false)
  })

  it('computes canonical JSON key order and consensus-spaced epochs', () => {
    const tipHeight = 4230
    const tipTime = 1_800_000_000
    const [start, end] = computeProposalEpochs(GOVERNANCE_PARAMS.testnet, 4248, 2, tipHeight, tipTime)
    const cycleSecs = 24 * 150
    expect(end - start).toBe(cycleSecs * 2)

    const json = buildProposalDataJson('testnet', baseDraft, tipHeight, tipTime)
    expect(json).toBe(
      `{"name":"my-proposal_1","payment_address":"${TESTNET_ADDR}","payment_amount":12.50,"url":"https://dash.org/p","start_epoch":${start},"end_epoch":${end},"type":1}`,
    )
  })

  it('lists all invalid draft fields in wizard order', () => {
    const bad: ProposalDraft = {
      name: 'bad name',
      url: 'not-a-url',
      paymentAddress: MAINNET_ADDR,
      paymentAmountDuffs: 0n,
      paymentCount: 13,
      firstSuperblockHeight: 9999,
    }
    expect(validateProposalDraft('testnet', bad, 4230, 1_800_000_000)).toEqual([
      'name',
      'url',
      'paymentAddress',
      'paymentAmount',
      'paymentCount',
      'firstSuperblockHeight',
    ])
    expect(validateProposalDraft('testnet', baseDraft, 4230, 1_800_000_000)).toEqual([])
  })

  it('keeps govobj hash stable when collateral hash is attached and builds OP_RETURN script', () => {
    const unsigned = buildProposalGovObject('testnet', baseDraft, 4230, 1_800_000_000, 1_800_000_000)
    const collateralTxid = 'ab'.repeat(32)
    const withCollateral = buildProposalGovObject('testnet', baseDraft, 4230, 1_800_000_000, 1_800_000_000, collateralTxid)

    expect(withCollateral.hash()).toBe(unsigned.hash())
    expect(PROPOSAL_FEE_DUFFS).toBe(100_000_000n)

    const script = buildProposalCollateralScript(unsigned.hash())
    const bytes = script.bytes()
    expect(bytes[0]).toBe(0x6a)
    expect(bytes[1]).toBe(0x20)
    expect(Array.from(bytes.slice(2))).toEqual(Array.from(hash32Bytes(unsigned.hash())))
  })

  it('derives proposal lifecycle statuses from confirmations and public presence', () => {
    expect(deriveProposalStatus('waiting_confirmations', 0, false)).toBe('waiting_confirmations')
    expect(deriveProposalStatus('waiting_confirmations', 1, false)).toBe('ready_to_submit')
    expect(deriveProposalStatus('submitted', 6, false)).toBe('submitted')
    expect(deriveProposalStatus('submitted', 6, true)).toBe('active')
    expect(deriveProposalStatus('failed', 0, false)).toBe('failed')
    expect(proposalHasFullConfirmations(5)).toBe(false)
    expect(proposalHasFullConfirmations(6)).toBe(true)
  })
})
