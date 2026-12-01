import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ThemeProvider } from 'dash-ui-kit/react'
import {
  CollateralShare,
  ExtNetInfo,
  Input,
  NetInfoEntryType,
  NetInfoPurpose,
  OutPoint,
  Output,
  PrivateKey,
  Script,
  signHash,
  Transaction,
  TransactionType,
} from 'dash-core-sdk'
import { ProRegTX } from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import type { SharedRegistrationFundingPreviewDto, WalletAddressDto } from '@renderer/api/types'
import PendingSharedRegistrationCard from '@renderer/components/pages/masternodes/shared/PendingSharedRegistrationCard'
import { SharedWizardDone } from '@renderer/components/pages/masternodes/shared/SharedWizardSteps'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import { PENDING_SHARED_CARD_COPY, SHARED_WIZARD_COPY } from '@renderer/constants/sharedRegistration'

vi.stubGlobal('React', React)
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import {
  canSignSharedStage,
  formatConsentSignaturesForCopy,
  inspectSharedRegistrationHex,
  isPlausibleTxHex,
  normalizeSharedTxHex,
  recommendedSharedStage,
  resolveNextFundingTxHex,
  resolveSharedWalletOwnership,
} from '@renderer/utils/sharedRegistration'

function makePreview(overrides: Partial<SharedRegistrationFundingPreviewDto> = {}): SharedRegistrationFundingPreviewDto {
  return {
    consentHash: 'ab'.repeat(32),
    shares: [
      {
        index: 0,
        amountDuffs: 60_000_000_000n,
        ownerAddress: 'Xowner0',
        refundAddress: 'Xrefund0',
        rewardAddress: 'Xreward0',
      },
      {
        index: 1,
        amountDuffs: 40_000_000_000n,
        ownerAddress: 'Xowner1',
        refundAddress: null,
        rewardAddress: null,
      },
    ],
    signableShares: [0],
    outputs: [
      { address: null, amountDuffs: 100_000_000_000n, collateral: true },
    ],
    collateralDuffs: 100_000_000_000n,
    warning: null,
    fundingInputs: [
      { index: 0, address: 'Xfund0', amountDuffs: 60_000_000_000n },
    ],
    fundingTotalDuffs: 60_000_000_000n,
    unresolvedInputs: 1,
    ...overrides,
  }
}

function makeWalletAddress(address: string): WalletAddressDto {
  return {
    walletId: 'w1',
    accountId: 0,
    address,
    derivationPath: "m/44'/1'/0'/0/0",
    index: 0,
    isChange: 0,
    isUsed: false,
    isLocked: false,
    balance: 0n,
    txCount: 0,
    label: null,
    usdBalance: null,
  }
}

function buildSharedProRegHex(options: {
  type?: number
  owners: PrivateKey[]
  voting: PrivateKey
  consentedIndices?: number[]
  signedInput?: boolean
}): string {
  const p2pkh = (hash: string): Script => Script.fromHex(`76a914${hash}88ac`)
  const shares = options.owners.map((owner, index) => new CollateralShare(
    index === 0 ? 60_000_000_000n : 40_000_000_000n,
    p2pkh('f5e39ebf4b0ede3685a8de904d71bea7c71a5f9d'),
    p2pkh('868a3bf8d8cf221118b526b9c6b114dc3b18e4d7'),
    owner.getPublicKey().getPublicKeyHash(),
  ))
  const netInfo = new ExtNetInfo(1, new Map([
    [NetInfoPurpose.CORE_P2P, [{ type: NetInfoEntryType.Service, network: 1, address: '203.0.113.10', port: 19999 }]],
  ]))
  const opPub = 'b1861e7cebdb77ae860788edf2d8b80fda62bcd4647a4cee6841b753b7c438b4c084554b2d71703891092b6d9e509f05'
  const payload = new ProRegTX(
    3,
    options.type ?? 0,
    0,
    new OutPoint('00'.repeat(32), 0),
    undefined,
    undefined,
    '00'.repeat(20),
    opPub,
    options.voting.getPublicKey().getPublicKeyHash(),
    500,
    new Script(),
    '00'.repeat(32),
    options.type === 1 ? '11'.repeat(20) : undefined,
    undefined,
    undefined,
    '',
    {
      netInfo,
      payouts: [],
      shares,
      joinSigs: shares.map(() => '00'.repeat(65)),
      earlyPeriodBlocks: 17280,
      earlyPenalty: 500_000_000n,
    },
  )
  const inputScript = options.signedInput ? Script.fromHex('4730440220' + '11'.repeat(64)) : new Script()
  const tx = new Transaction(
    [new Input('aa'.repeat(32), 0, inputScript, 0xffffffff)],
    [new Output(100_000_000_000n, Script.sharedCollateral())],
    0,
    3,
    TransactionType.TRANSACTION_PROVIDER_REGISTER,
    payload,
  )
  const digest = hexToBytes(tx.consentHash()).toReversed()
  payload.joinSigs = options.owners.map((owner, index) => (
    options.consentedIndices?.includes(index)
      ? bytesToHex(signHash(digest, owner))
      : '00'.repeat(65)
  ))
  return tx.hex()
}

describe('sharedRegistration helpers', () => {
  it('normalizes whitespace and 0x prefixes from pasted tx hex and validates hex shape', () => {
    const sample = 'aa'.repeat(32)
    expect(normalizeSharedTxHex(` 0x${sample.slice(0, 10)}\n${sample.slice(10)} `)).toBe(sample)
    expect(isPlausibleTxHex(sample)).toBe(true)
    expect(isPlausibleTxHex('abcd')).toBe(false)
    expect(isPlausibleTxHex('ab'.repeat(31) + 'a')).toBe(false)
    expect(isPlausibleTxHex('zz'.repeat(32))).toBe(false)
  })

  it('determines signing eligibility separately for Consent and Funding stages and blocks incomplete joinSigs', () => {
    expect(canSignSharedStage(null, SharedRegistrationStage.Consent)).toEqual({ canSign: false, reason: null })

    const fullPreview = makePreview()
    expect(canSignSharedStage(fullPreview, SharedRegistrationStage.Consent)).toEqual({ canSign: true, reason: null })
    expect(canSignSharedStage(fullPreview, SharedRegistrationStage.Funding)).toEqual({ canSign: true, reason: null })

    const noShares = makePreview({ signableShares: [] })
    expect(canSignSharedStage(noShares, SharedRegistrationStage.Consent)).toEqual({
      canSign: false,
      reason: SHARED_WIZARD_COPY.noSignableShares,
    })
    expect(canSignSharedStage(noShares, SharedRegistrationStage.Funding)).toEqual({ canSign: true, reason: null })

    const backendWalletSharePreview = makePreview({ signableShares: [1] })
    const ownershipBeforeImport = resolveSharedWalletOwnership(backendWalletSharePreview, [makeWalletAddress('Xowner1')])
    expect(ownershipBeforeImport.walletOwnedShareIndices).toEqual([1])
    expect(ownershipBeforeImport.untrackedWalletOwnerAddresses).toEqual(['Xowner1'])
    expect(canSignSharedStage(backendWalletSharePreview, SharedRegistrationStage.Consent)).toEqual({
      canSign: true,
      reason: null,
    })

    const ownershipAfterImport = resolveSharedWalletOwnership(
      backendWalletSharePreview,
      [makeWalletAddress('Xowner1')],
      [{ role: 'owner', publicKey: 'Xowner1' }],
    )
    expect(ownershipAfterImport.walletOwnedShareIndices).toEqual([1])
    expect(ownershipAfterImport.untrackedWalletOwnerAddresses).toEqual([])

    const partialInspection = {
      nodeType: 'Regular' as const,
      serviceAddress: '203.0.113.10:19999',
      votingAddress: 'yVoting',
      operatorPublicKey: 'aa'.repeat(48),
      shareConsentValid: [true, false],
      consentedShareCount: 1,
      allSharesConsented: false,
      signedInputIndices: [],
    }
    expect(canSignSharedStage(fullPreview, SharedRegistrationStage.Funding, partialInspection)).toEqual({
      canSign: false,
      reason: 'Only 1 of 2 shares have consented so far. Wait for the combined ProRegTx after every participant signs Step 1.',
    })

    const noFunding = makePreview({ fundingInputs: [], fundingTotalDuffs: 0n })
    expect(canSignSharedStage(noFunding, SharedRegistrationStage.Funding)).toEqual({
      canSign: false,
      reason: SHARED_WIZARD_COPY.noFundingInputs,
    })
  })

  it('inspects shared ProRegTx hex for node type, service, joinSigs consent validity, signed inputs, and recommended stage', () => {
    const owner1 = PrivateKey.fromBytes(new Uint8Array(32).fill(5), 'testnet')
    const owner2 = PrivateKey.fromBytes(new Uint8Array(32).fill(6), 'testnet')
    const voting = PrivateKey.fromBytes(new Uint8Array(32).fill(7), 'testnet')

    const preparedHex = buildSharedProRegHex({
      type: 1,
      owners: [owner1, owner2],
      voting,
      consentedIndices: [0],
    })
    const prepared = inspectSharedRegistrationHex(preparedHex, 'testnet')
    expect(prepared).not.toBeNull()
    expect(prepared!.nodeType).toBe('Evo')
    expect(prepared!.serviceAddress).toBe('203.0.113.10:19999')
    expect(prepared!.votingAddress).toBe(voting.getAddress())
    expect(prepared!.shareConsentValid).toEqual([true, false])
    expect(prepared!.consentedShareCount).toBe(1)
    expect(prepared!.allSharesConsented).toBe(false)
    expect(prepared!.signedInputIndices).toEqual([])

    const preview = makePreview({ signableShares: [1] })
    expect(recommendedSharedStage(preview, prepared)).toBe(SharedRegistrationStage.Consent)

    const combinedHex = buildSharedProRegHex({
      type: 0,
      owners: [owner1, owner2],
      voting,
      consentedIndices: [0, 1],
      signedInput: true,
    })
    const combined = inspectSharedRegistrationHex(combinedHex, 'testnet')
    expect(combined).not.toBeNull()
    expect(combined!.nodeType).toBe('Regular')
    expect(combined!.shareConsentValid).toEqual([true, true])
    expect(combined!.consentedShareCount).toBe(2)
    expect(combined!.allSharesConsented).toBe(true)
    expect(combined!.signedInputIndices).toEqual([0])
    expect(recommendedSharedStage(preview, combined)).toBe(SharedRegistrationStage.Funding)
    expect(inspectSharedRegistrationHex('not-hex', 'testnet')).toBeNull()
  })

  it('formats single and multi-share consent signatures cleanly for clipboard copy', () => {
    expect(formatConsentSignaturesForCopy([{ shareIndex: 0, signature: 'sig0==' }])).toBe('sig0==')
    expect(formatConsentSignaturesForCopy([
      { shareIndex: 0, signature: 'sig0==' },
      { shareIndex: 2, signature: 'sig2==' },
    ])).toBe('Share #1: sig0==\nShare #3: sig2==')
  })

  it('makes forward steps clickable and renders skipped earlier steps without checkmarks when configured', () => {
    const steps = [
      { label: 'Step One', canAdvance: false, content: React.createElement('div', null, 'One') },
      { label: 'Step Two', canAdvance: false, content: React.createElement('div', null, 'Two') },
      { label: 'Step Three', content: React.createElement('div', null, 'Three') },
    ]
    const defaultHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(TransferWizard, {
          steps,
          currentStep: 0,
          allowStepClick: true,
          onSubmit: vi.fn(),
        }),
      }),
    )
    expect(defaultHtml).not.toContain('Step Two</span></button>')
    expect(defaultHtml).not.toContain('Step Three</span></button>')

    const jumpHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(TransferWizard, {
          steps,
          currentStep: 0,
          allowStepClick: true,
          allowAnyStepClick: true,
          onSubmit: vi.fn(),
        }),
      }),
    )
    expect(jumpHtml).toContain('Step Two</span></button>')
    expect(jumpHtml).toContain('Step Three</span></button>')

    const skippedHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(TransferWizard, {
          steps,
          currentStep: 2,
          allowStepClick: true,
          allowAnyStepClick: true,
          skippedSteps: new Set([0, 1]),
          onSubmit: vi.fn(),
        }),
      }),
    )
    expect(skippedHtml).not.toContain('<svg')
    expect(skippedHtml).toContain('>1</span>')
    expect(skippedHtml).toContain('>2</span>')
  })

  it('keeps fundingTxHex empty across Step 3 to Step 4 unless all shares have already consented', () => {
    const preparedHex = 'ab'.repeat(40)
    const distinctCombinedHex = 'cd'.repeat(40)

    expect(resolveNextFundingTxHex('', preparedHex, false)).toBe('')
    expect(resolveNextFundingTxHex(preparedHex, preparedHex, false)).toBe('')
    expect(resolveNextFundingTxHex(` 0x${preparedHex}\n`, preparedHex, false)).toBe('')
    expect(resolveNextFundingTxHex(distinctCombinedHex, preparedHex, false)).toBe(distinctCombinedHex)

    expect(resolveNextFundingTxHex('', distinctCombinedHex, true)).toBe(distinctCombinedHex)
    expect(resolveNextFundingTxHex(preparedHex, distinctCombinedHex, true)).toBe(preparedHex)
  })

  it('omits consent digest from PendingSharedRegistrationCard and renders uniform compact footer buttons with themed close icon', () => {
    const consentHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(PendingSharedRegistrationCard, {
          entry: {
            consentHash: '74'.repeat(32),
            nodeType: 'Regular',
            serviceAddress: null,
            votingAddress: 'yVoting',
            operatorPublicKey: 'aa'.repeat(48),
            collateralDuffs: 100_000_000_000n,
            ownedDuffs: 10_000_000_000n,
            ownedShareIndices: [0],
            shares: [{ ownerAddress: 'ySrU1RQK1dDmFXhmEWLmaqTbT3LHoZfaBo', amountDuffs: 10_000_000_000n }],
            stage: 'consent_signed',
            signedInputs: [],
            consentSignatures: [{ shareIndex: 0, signature: 'sig0==' }],
            createdAt: 1,
            updatedAt: 2,
          },
          onContinueSigning: vi.fn(),
          onDismiss: vi.fn(),
        }),
      }),
    )
    expect(consentHtml).not.toContain(PENDING_SHARED_CARD_COPY.consentHashLabel)
    expect(consentHtml).toContain('dash-text-default')
    expect(consentHtml).toContain(PENDING_SHARED_CARD_COPY.copySignatureButton)
    expect(consentHtml).toContain(PENDING_SHARED_CARD_COPY.continueSigningButton)
    expect(consentHtml).toContain('dash-btn-base')

    const fundingHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(PendingSharedRegistrationCard, {
          entry: {
            consentHash: '74'.repeat(32),
            nodeType: 'Regular',
            serviceAddress: null,
            votingAddress: 'yVoting',
            operatorPublicKey: 'aa'.repeat(48),
            collateralDuffs: 100_000_000_000n,
            ownedDuffs: 10_000_000_000n,
            ownedShareIndices: [0],
            shares: [{ ownerAddress: 'ySrU1RQK1dDmFXhmEWLmaqTbT3LHoZfaBo', amountDuffs: 10_000_000_000n }],
            stage: 'funding_signed',
            signedInputs: [3],
            signedFundingHex: 'ef'.repeat(48),
            createdAt: 1,
            updatedAt: 2,
          },
          onContinueSigning: vi.fn(),
          onDismiss: vi.fn(),
        }),
      }),
    )
    expect(fundingHtml).not.toContain(PENDING_SHARED_CARD_COPY.consentHashLabel)
    expect(fundingHtml).toContain(PENDING_SHARED_CARD_COPY.updateFundingButton)
    expect(fundingHtml).toContain(PENDING_SHARED_CARD_COPY.copySignedHexButton)
    const footerButtons = fundingHtml.match(/<button[^>]*>.*?<\/button>/g) ?? []
    expect(footerButtons.some(btn => btn.includes(PENDING_SHARED_CARD_COPY.updateFundingButton) && btn.includes('dash-btn-base'))).toBe(true)
    expect(footerButtons.some(btn => btn.includes(PENDING_SHARED_CARD_COPY.copySignedHexButton) && btn.includes('dash-btn-base'))).toBe(true)
  })

  it('omits consent digest and renders copy signed transaction CTA on SharedWizardDone', () => {
    const signedHex = 'deadbeef'.repeat(16)
    const doneHtml = renderToStaticMarkup(
      React.createElement(ThemeProvider, {
        initialTheme: 'dark',
        children: React.createElement(SharedWizardDone, {
          result: {
            signedHex,
            signedInputs: [3],
            preview: makePreview(),
          },
          inspection: null,
          onDone: vi.fn(),
        }),
      }),
    )
    expect(doneHtml).not.toContain(SHARED_WIZARD_COPY.consentHashLabel)
    expect(doneHtml).toContain(signedHex)
    expect(doneHtml).toContain(SHARED_WIZARD_COPY.backToShared)
    expect(doneHtml).toContain(SHARED_WIZARD_COPY.copySignedHexButton)
  })
})
