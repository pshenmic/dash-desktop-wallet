import { sha256 } from '@noble/hashes/sha2.js'
import { createBase58check } from '@scure/base'
import { ThemeProvider } from 'dash-ui-kit/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MasternodeRegistrationDto, MasternodeRegistrationPreviewDto, MasternodeRegistrationResult, SelectableUtxo } from '@renderer/api/types'
import PrepareCollateralSection from '@renderer/components/pages/masternodes/nodes/PrepareCollateralSection'
import {
  RegisterStepAddresses,
  RegisterStepCollateral,
  RegisterStepNetwork,
  RegisterStepNodeType,
  RegisterStepReview,
  RegisterWizardDone,
} from '@renderer/components/pages/masternodes/nodes/RegisterWizardSteps'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import { COLLATERAL_CONFIRMATION_POLL_MS } from '@renderer/constants'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MASTERNODE_COLLATERAL_PREP_COPY } from '@renderer/constants/masternodeCollateralPrep'
import { REGISTER_MASTERNODE_COPY } from '@renderer/constants/masternodeNodes'
import {
  COMBINE_COLLATERAL_SELECTION,
  KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
  REGISTER_WIZARD_COPY,
} from '@renderer/constants/masternodeRegistration'
import type { RegisterWizardDraft, RegisterWizardValidation } from '@renderer/types/MasternodeRegistrationWizard'
import { davToDash } from '@renderer/utils/balance'
import { buildKeyPreviewRegistrationDto, isCollateralConfirmationError, keyPreviewRequestKey, validateRegistrationWizard } from '@renderer/utils/masternodeActions'
import { createInitialRegisterDraft, createInitialRegisterWizardState } from '@renderer/utils/masternodeRegistrationDraft'

vi.mock('dash-ui-kit/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('dash-ui-kit/react')>()),
  Identifier: ({ children }: { children?: React.ReactNode }) => React.createElement('span', null, children),
}))
vi.stubGlobal('React', React)

const base58check = createBase58check(sha256)

function makeDashAddress(version: number, fill: number): string {
  const payload = new Uint8Array(21)
  payload[0] = version
  payload.fill(fill, 1)
  return base58check.encode(payload)
}

function makeCoin(overrides: Partial<SelectableUtxo> = {}): SelectableUtxo {
  return {
    txid: 'a'.repeat(64),
    vout: 0,
    address: makeDashAddress(140, 1),
    satoshis: 100_000_000_000n,
    height: 150,
    timestamp: null,
    confirmations: 10,
    isLocked: false,
    ...overrides,
  }
}

function makeValidation(overrides: Partial<RegisterWizardValidation> = {}): RegisterWizardValidation {
  return {
    step1Error: null,
    step2Error: null,
    step3Error: null,
    dto: null,
    selectedCoin: makeCoin(),
    manualOutpointMissingFromWallet: false,
    ...overrides,
  }
}

function makePreview(overrides: Partial<MasternodeRegistrationPreviewDto> = {}): MasternodeRegistrationPreviewDto {
  return {
    type: 'Regular',
    collateral: { txid: 'a'.repeat(64), vout: 0 },
    internalCollateral: false,
    collateralAddress: null,
    ownerAddress: makeDashAddress(140, 10),
    votingAddress: makeDashAddress(140, 11),
    operatorPublicKey: 'ab'.repeat(48),
    serviceAddress: null,
    payoutAddress: makeDashAddress(140, 12),
    operatorReward: 0,
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    ownerKeyIndex: 0,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    inputs: [],
    outputs: [],
    feeDuffs: 250n,
    unsignedHex: '01000000',
    ...overrides,
  }
}

function renderWithTheme(element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(ThemeProvider, { initialTheme: 'dark', children: element }),
  )
}

describe('buildKeyPreviewRegistrationDto', () => {
  const defaultPayout = makeDashAddress(140, 2)
  const customPayout = makeDashAddress(140, 3)
  const customOwner = makeDashAddress(140, 4)
  const customVoting = makeDashAddress(140, 5)
  const customBls = 'cd'.repeat(48)

  it('builds Automatic single-tx DTO without an existing coin and requires selectedCoin only for prepare/manual modes', () => {
    const autoDraft = createInitialRegisterDraft('testnet')
    expect(buildKeyPreviewRegistrationDto({
      draft: autoDraft,
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toEqual({
      type: 'Regular',
      collateral: null,
      fundingSource: null,
      serviceAddress: null,
      payoutAddress: defaultPayout,
      operatorReward: 0,
      ownerAddress: null,
      votingAddress: null,
      operatorPublicKey: null,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })

    expect(buildKeyPreviewRegistrationDto({
      draft: autoDraft,
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
      walletUtxos: [makeCoin({ satoshis: 50_000_000_000n })],
    })).toBeNull()

    const prepareDraft: RegisterWizardDraft = { ...autoDraft, collateralSource: 'prepare' }
    expect(buildKeyPreviewRegistrationDto({
      draft: prepareDraft,
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toBeNull()

    const confirmingCoin = makeCoin({ height: 0, confirmations: 0 })
    expect(buildKeyPreviewRegistrationDto({
      draft: prepareDraft,
      selectedCoin: confirmingCoin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toEqual({
      type: 'Regular',
      collateral: { txid: confirmingCoin.txid, vout: confirmingCoin.vout },
      serviceAddress: null,
      payoutAddress: defaultPayout,
      operatorReward: 0,
      ownerAddress: null,
      votingAddress: null,
      operatorPublicKey: null,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })
  })

  it('builds single-tx fundingSource outpoints DTO in select-coins mode and existing collateral DTO in prepare mode', () => {
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, satoshis: 60_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 1, satoshis: 50_000_000_000n })
    const selectCoinsDraft: RegisterWizardDraft = {
      ...createInitialRegisterDraft('testnet'),
      collateralSource: 'select-coins',
      selectedFundingOutpoints: [`${coinA.txid}:0`, `${coinB.txid}:1`],
    }
    expect(buildKeyPreviewRegistrationDto({
      draft: selectCoinsDraft,
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
      walletUtxos: [coinA, coinB],
    })).toEqual({
      type: 'Regular',
      collateral: null,
      fundingSource: {
        kind: 'outpoints',
        outpoints: [
          { txid: coinA.txid, vout: 0 },
          { txid: coinB.txid, vout: 1 },
        ],
      },
      serviceAddress: null,
      payoutAddress: defaultPayout,
      operatorReward: 0,
      ownerAddress: null,
      votingAddress: null,
      operatorPublicKey: null,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })

    const coin = makeCoin()
    const baseDraft: RegisterWizardDraft = {
      ...createInitialRegisterDraft('testnet'),
      collateralSource: 'prepare',
    }
    expect(buildKeyPreviewRegistrationDto({
      draft: baseDraft,
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toEqual({
      type: 'Regular',
      collateral: { txid: coin.txid, vout: coin.vout },
      serviceAddress: null,
      payoutAddress: defaultPayout,
      operatorReward: 0,
      ownerAddress: null,
      votingAddress: null,
      operatorPublicKey: null,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })

    const externalDraft: RegisterWizardDraft = {
      ...baseDraft,
      payoutMode: 'external',
      payoutAddress: customPayout,
      ownerMode: 'external',
      ownerAddress: customOwner,
      votingMode: 'external',
      votingAddress: customVoting,
      operatorMode: 'external',
      operatorPublicKey: customBls.toUpperCase(),
      operatorRewardPercent: '7.5',
      serviceMode: 'now',
      serviceIp: '45.67.89.10',
      servicePort: '19999',
    }
    expect(buildKeyPreviewRegistrationDto({
      draft: externalDraft,
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toEqual({
      type: 'Regular',
      collateral: { txid: coin.txid, vout: coin.vout },
      serviceAddress: '45.67.89.10:19999',
      payoutAddress: customPayout,
      operatorReward: 750,
      ownerAddress: customOwner,
      votingAddress: customVoting,
      operatorPublicKey: customBls,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    })
  })

  it('falls back to a distinct valid payout address when custom payout is invalid or collides with owner/voting', () => {
    const coin = makeCoin()
    const draft: RegisterWizardDraft = {
      ...createInitialRegisterDraft('testnet'),
      payoutMode: 'external',
      payoutAddress: customOwner,
      ownerMode: 'external',
      ownerAddress: customOwner,
    }
    const dto = buildKeyPreviewRegistrationDto({
      draft,
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    expect(dto?.payoutAddress).toBe(defaultPayout)

    const fallbackDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...draft,
        payoutMode: 'wallet',
        votingMode: 'external',
        votingAddress: coin.address,
      },
      selectedCoin: coin,
      defaultPayoutAddress: customOwner,
      network: 'testnet',
      fallbackPayoutAddresses: [customPayout],
    })
    expect(fallbackDto?.payoutAddress).toBe(customPayout)
  })

  it('supplies safe Evo placeholders before Step 3 fields are entered and avoids core port collisions', () => {
    const coin = makeCoin()
    const draft: RegisterWizardDraft = {
      ...createInitialRegisterDraft('testnet'),
      type: 'Evo',
      serviceMode: 'now',
      serviceIp: '45.67.89.10',
      servicePort: '36656',
    }
    const previewDto = buildKeyPreviewRegistrationDto({
      draft,
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    expect(previewDto).not.toBeNull()
    expect(previewDto?.platformNodeId).toBeNull()
    expect(previewDto?.platformP2PPort).not.toBe(36656)
    expect(previewDto?.platformHttpPort).toBe(1443)

    const customNodeId = 'ab'.repeat(20)
    const populatedDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...createInitialRegisterDraft('mainnet'),
        type: 'Evo',
        platformNodeId: customNodeId,
        platformP2PPort: '26656',
        platformHttpPort: '443',
      },
      selectedCoin: makeCoin({ address: makeDashAddress(76, 1) }),
      defaultPayoutAddress: makeDashAddress(76, 2),
      network: 'mainnet',
    })
    expect(populatedDto?.platformNodeId).toBeNull()
    expect(populatedDto?.platformP2PPort).toBe(26656)
    expect(populatedDto?.platformHttpPort).toBe(443)
  })

  it('builds a stable keyPreviewRequestKey independent of payout, owner, voting, service, and Evo network fields', () => {
    const coin = makeCoin()
    const prepareBase: RegisterWizardDraft = {
      ...createInitialRegisterDraft('testnet'),
      collateralSource: 'prepare',
    }
    const baseDto = buildKeyPreviewRegistrationDto({
      draft: prepareBase,
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    const editedDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...prepareBase,
        payoutMode: 'external',
        payoutAddress: customPayout,
        ownerMode: 'external',
        ownerAddress: customOwner,
        votingMode: 'external',
        votingAddress: customVoting,
        operatorRewardPercent: '12.5',
        serviceMode: 'now',
        serviceIp: '45.67.89.10',
        servicePort: '19999',
      },
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })

    expect(keyPreviewRequestKey(null)).toBeNull()
    expect(keyPreviewRequestKey(baseDto)).not.toBeNull()
    expect(keyPreviewRequestKey(editedDto)).toBe(keyPreviewRequestKey(baseDto))

    const externalOperatorDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...prepareBase,
        operatorMode: 'external',
        operatorPublicKey: customBls,
      },
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    const evoDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...prepareBase,
        type: 'Evo',
      },
      selectedCoin: coin,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    const otherCoinDto = buildKeyPreviewRegistrationDto({
      draft: prepareBase,
      selectedCoin: makeCoin({ vout: 1 }),
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    const singleTxAutoDto = buildKeyPreviewRegistrationDto({
      draft: createInitialRegisterDraft('testnet'),
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })
    const singleTxSelectDto = buildKeyPreviewRegistrationDto({
      draft: {
        ...createInitialRegisterDraft('testnet'),
        collateralSource: 'select-coins',
        selectedFundingOutpoints: [`${coin.txid}:0`],
      },
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })

    expect(keyPreviewRequestKey(externalOperatorDto)).not.toBe(keyPreviewRequestKey(baseDto))
    expect(keyPreviewRequestKey(evoDto)).not.toBe(keyPreviewRequestKey(baseDto))
    expect(keyPreviewRequestKey(otherCoinDto)).not.toBe(keyPreviewRequestKey(baseDto))
    expect(keyPreviewRequestKey(singleTxAutoDto)).not.toBe(keyPreviewRequestKey(baseDto))
    expect(keyPreviewRequestKey(singleTxSelectDto)).not.toBe(keyPreviewRequestKey(singleTxAutoDto))
  })
})

describe('isCollateralConfirmationError', () => {
  it('matches collateral confirmation messages case-insensitively and rejects unrelated or null values', () => {
    expect(isCollateralConfirmationError('Collateral needs a confirmation first')).toBe(true)
    expect(isCollateralConfirmationError('RPC error: collateral needs a confirmation first before ProRegTx')).toBe(true)
    expect(isCollateralConfirmationError('Insufficient fee funds')).toBe(false)
    expect(isCollateralConfirmationError(null)).toBe(false)
    expect(isCollateralConfirmationError(undefined)).toBe(false)
  })
})

describe('TransferWizard fullWidth', () => {
  const steps = [{ label: 'Step 1', content: React.createElement('div', null, 'body') }]

  it('applies max-w-170 by default and omits it when fullWidth is true', () => {
    const defaultMarkup = renderWithTheme(
      React.createElement(TransferWizard, { steps, onSubmit: () => {} }),
    )
    expect(defaultMarkup).toContain('max-w-170')

    const fullWidthMarkup = renderWithTheme(
      React.createElement(TransferWizard, { steps, onSubmit: () => {}, fullWidth: true }),
    )
    expect(fullWidthMarkup).not.toContain('max-w-170')
  })
})

describe('RegisterWizardSteps UI', () => {
  const defaultPayout = makeDashAddress(140, 2)
  const sharedProps = {
    draft: createInitialRegisterDraft('testnet'),
    updateDraft: () => {},
    validation: makeValidation(),
    network: 'testnet' as const,
    defaultPayoutAddress: defaultPayout,
    addressOptions: [],
    badgeFor: (address: string) => (address === defaultPayout ? 'Payout' : undefined),
    addressesLoading: false,
    addressesError: null,
    onRetryAddresses: () => {},
  }

  it('renders Auto/Custom toggles and full live address values on Step 3 without operator fields', () => {
    const keyPreview = makePreview({ ownerKeyIndex: 2, votingKeyIndex: 2, operatorKeyIndex: 2 })
    const collateralAddr = makeDashAddress(140, 15)
    const markup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: makeCoin({ address: collateralAddr }) }),
        keyPreview,
        keyPreviewLoading: false,
        keyPreviewError: null,
      }),
    )

    expect(markup.replace(/&amp;/g, '&')).toContain(REGISTER_WIZARD_COPY.addressesHeading)
    expect(markup).toContain(REGISTER_WIZARD_COPY.modeAuto)
    expect(markup).toContain(REGISTER_WIZARD_COPY.modeCustom)
    expect(markup).toContain('viewBox="0 0 10 8"')
    expect(markup).toContain('opacity-48')
    expect(markup).toContain('p-1 h-8 rounded-xl')
    expect(markup).toContain('h-6 rounded-lg px-3 py-1 inline-flex items-center justify-center gap-2.5')
    expect(markup).toContain('h-6 rounded-lg px-6 py-1 inline-flex items-center justify-center')
    expect(markup).toContain(defaultPayout)
    expect(markup).toContain(keyPreview.ownerAddress)
    expect(markup).toContain(keyPreview.votingAddress)
    expect(markup).toContain(collateralAddr)
    expect(markup).toContain(REGISTER_WIZARD_COPY.collateralSetByWallet)
    expect(markup).toContain(`${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}2`)
    expect(markup).not.toContain(keyPreview.operatorPublicKey)
    expect(markup).not.toContain(REGISTER_WIZARD_COPY.operatorKeyLabel)
    expect(markup).not.toContain('role="radiogroup"')
  })

  it('renders Type, Prepare, and Service panel steps with Figma copy and full operator BLS key', () => {
    const typeMarkup = renderWithTheme(
      React.createElement(RegisterStepNodeType, {
        draft: createInitialRegisterDraft('testnet'),
        updateDraft: () => {},
      }),
    )
    expect(typeMarkup).toContain(REGISTER_WIZARD_COPY.nodeTypeHeading)
    expect(typeMarkup).toContain(REGISTER_WIZARD_COPY.regularTitle)
    expect(typeMarkup).toContain(REGISTER_WIZARD_COPY.evoTitle)
    expect(typeMarkup).toContain('Voting weight')
    expect(typeMarkup).toContain('Rewards')
    expect(typeMarkup).toContain('Network')
    expect(typeMarkup).toContain('Estimated APY')
    expect(typeMarkup).toContain(REGISTER_WIZARD_COPY.apyDisclaimer)

    const prepareAutoMarkup = renderWithTheme(
      React.createElement(RegisterStepCollateral, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: null, unlockedSpendableDuffs: 150_000_000_000n, autoCollateralShortfallDuffs: 0n }),
        resolvedCollateralSource: 'auto',
        activeCollateral: '',
        walletUtxos: [makeCoin({ satoshis: 150_000_000_000n })],
        utxosLoading: false,
        utxosError: null,
        preparedOutpoint: null,
        prepareSection: React.createElement('div', null, 'PREP_BODY'),
        onRetryUtxos: () => {},
      }),
    )
    expect(prepareAutoMarkup).toContain(REGISTER_WIZARD_COPY.collateralHeading)
    expect(prepareAutoMarkup).toContain(REGISTER_WIZARD_COPY.collateralAutomaticTitle)
    expect(prepareAutoMarkup).toContain(REGISTER_WIZARD_COPY.collateralManualTitle)
    expect(prepareAutoMarkup).toContain(REGISTER_WIZARD_COPY.collateralManualBadge)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.singleTxReadinessHeading)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.singleTxBadge)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.singleTxExplanation)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.singleTxRequiredCollateralLabel)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.singleTxUnlockedBalanceLabel)
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.collateralAddressLabel)
    expect(prepareAutoMarkup).not.toContain('PREP_BODY')
    expect(prepareAutoMarkup).not.toContain(REGISTER_WIZARD_COPY.manualTxidLabel)
    expect(prepareAutoMarkup).toContain(REGISTER_WIZARD_COPY.collateralFooterNote)

    const prepareManualCoinsMarkup = renderWithTheme(
      React.createElement(RegisterStepCollateral, {
        ...sharedProps,
        resolvedCollateralSource: 'prepare',
        activeCollateral: `${'a'.repeat(64)}:0`,
        utxosLoading: false,
        utxosError: null,
        preparedOutpoint: null,
        prepareSection: React.createElement('div', null, 'PREP_BODY'),
        onRetryUtxos: () => {},
      }),
    )
    expect(prepareManualCoinsMarkup).toContain(REGISTER_WIZARD_COPY.manualModePrepareCoins)
    expect(prepareManualCoinsMarkup).toContain(REGISTER_WIZARD_COPY.manualModeSelectCoins)
    expect(prepareManualCoinsMarkup).toContain(REGISTER_WIZARD_COPY.manualModeExistingOutpoint)
    expect(prepareManualCoinsMarkup).toContain('PREP_BODY')
    expect(prepareManualCoinsMarkup).not.toContain(REGISTER_WIZARD_COPY.manualTxidLabel)

    const selectCoin = makeCoin({ txid: 'c'.repeat(64), vout: 2, address: makeDashAddress(140, 17), satoshis: 120_000_000_000n })
    const internalCollatAddr = makeDashAddress(140, 18)
    const selectCoinsMarkup = renderWithTheme(
      React.createElement(RegisterStepCollateral, {
        ...sharedProps,
        draft: {
          ...createInitialRegisterDraft('testnet'),
          collateralSource: 'select-coins',
          selectedFundingOutpoints: [`${selectCoin.txid}:2`],
        },
        validation: makeValidation({
          selectedCoin: null,
          selectedFundingCoins: [selectCoin],
          selectedFundingTotalDuffs: selectCoin.satoshis,
          selectedFundingShortfallDuffs: 0n,
        }),
        resolvedCollateralSource: 'select-coins',
        activeCollateral: '',
        walletUtxos: [selectCoin],
        keyPreview: makePreview({
          internalCollateral: true,
          collateralAddress: internalCollatAddr,
          feeDuffs: 684n,
          outputs: [
            { role: 'recipient', address: internalCollatAddr, amount: 100_000_000_000n, unit: 'duffs', reference: null },
            { role: 'change', address: makeDashAddress(140, 19), amount: 19_999_999_316n, unit: 'duffs', reference: null },
          ],
        }),
        utxosLoading: false,
        utxosError: null,
        preparedOutpoint: null,
        prepareSection: React.createElement('div', null, 'PREP_BODY'),
        onRetryUtxos: () => {},
      }),
    )
    expect(selectCoinsMarkup).toContain(REGISTER_WIZARD_COPY.selectCoinsSectionHeading)
    expect(selectCoinsMarkup).toContain(REGISTER_WIZARD_COPY.selectCoinsPreviewHeading)
    expect(selectCoinsMarkup).toContain(selectCoin.address)
    expect(selectCoinsMarkup).toContain(`${selectCoin.txid}:2`)
    expect(selectCoinsMarkup).toContain(internalCollatAddr)
    expect(selectCoinsMarkup).toContain(`${davToDash(684n)} ${DASH_UNIT}`)
    expect(selectCoinsMarkup).not.toContain('PREP_BODY')

    const existingExactCoin = makeCoin({ txid: 'd'.repeat(64), vout: 0, address: makeDashAddress(140, 16) })
    const prepareManualOutpointMarkup = renderWithTheme(
      React.createElement(RegisterStepCollateral, {
        ...sharedProps,
        draft: { ...createInitialRegisterDraft('testnet'), collateralSource: 'manual' },
        resolvedCollateralSource: 'manual',
        activeCollateral: '',
        collateralCoins: [existingExactCoin],
        utxosLoading: false,
        utxosError: null,
        preparedOutpoint: null,
        prepareSection: React.createElement('div', null, 'PREP_BODY'),
        onRetryUtxos: () => {},
      }),
    )
    expect(prepareManualOutpointMarkup).toContain(REGISTER_WIZARD_COPY.manualModePrepareCoins)
    expect(prepareManualOutpointMarkup).toContain(REGISTER_WIZARD_COPY.manualModeSelectCoins)
    expect(prepareManualOutpointMarkup).toContain(REGISTER_WIZARD_COPY.manualModeExistingOutpoint)
    expect(prepareManualOutpointMarkup).toContain(REGISTER_WIZARD_COPY.existingWalletCollateralsHeading)
    expect(prepareManualOutpointMarkup).toContain(existingExactCoin.address)
    expect(prepareManualOutpointMarkup).toContain(`${existingExactCoin.txid}:0`)
    expect(prepareManualOutpointMarkup).toContain(REGISTER_WIZARD_COPY.manualTxidLabel)
    expect(prepareManualOutpointMarkup).not.toContain('PREP_BODY')
    expect(prepareManualOutpointMarkup).toMatch(/aria-pressed="true"[^>]*><svg[^>]*viewBox="0 0 10 8"[^>]*>[\s\S]*?<\/svg><span>Existing collateral UTXO<\/span><\/button>/)

    const keyPreview = makePreview({ ownerKeyIndex: 2, votingKeyIndex: 2, operatorKeyIndex: 3 })
    const serviceMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...sharedProps,
        keyPreview,
        keyPreviewLoading: false,
        keyPreviewError: null,
        platformNodeIdMode: 'wallet',
        derivedPlatformNodeId: null,
        platformNodeIdLoading: false,
        platformNodeIdError: null,
        onPlatformNodeIdChange: () => {},
        onUseWalletPlatformNodeId: () => {},
      }),
    )
    expect(serviceMarkup).toContain(REGISTER_WIZARD_COPY.serviceHeadingCore)
    expect(serviceMarkup).toContain(REGISTER_WIZARD_COPY.operatorKeyLabel)
    expect(serviceMarkup).toContain(keyPreview.operatorPublicKey)
    expect(serviceMarkup).toContain(`${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}3`)
    expect(serviceMarkup).toContain(REGISTER_WIZARD_COPY.pasteButton)
    expect(serviceMarkup).toContain('0%')
    expect(serviceMarkup).toContain('5%')
    expect(serviceMarkup).toContain('10%')
    expect(serviceMarkup).toContain('25%')
    expect(serviceMarkup).toContain(REGISTER_WIZARD_COPY.serviceFooterNote)
    expect(serviceMarkup).not.toContain('e.g. 45.67.89.10</')

    const panelWizardMarkup = renderWithTheme(
      React.createElement(TransferWizard, {
        steps: [
          { label: 'Type', content: React.createElement('div', null, 's1') },
          { label: 'Prepare', content: React.createElement('div', null, 's2') },
        ],
        onSubmit: () => {},
        fullWidth: true,
        variant: 'panel',
      }),
    )
    expect(panelWizardMarkup).toContain('min-h-[30.6875rem]')
    expect(panelWizardMarkup).not.toContain('max-w-170')
    expect(panelWizardMarkup).not.toContain('Back')

    const coin = makeCoin()
    const invalidOperator = validateRegistrationWizard(
      {
        ...createInitialRegisterDraft('testnet'),
        payoutMode: 'wallet',
        operatorMode: 'external',
        operatorPublicKey: 'bad',
      },
      [coin],
      [coin],
      'testnet',
      defaultPayout,
    )
    expect(invalidOperator.step2Error).toBeNull()
    expect(invalidOperator.step3Error).toContain('Operator public key')

    const portWithoutIp = validateRegistrationWizard(
      {
        ...createInitialRegisterDraft('testnet'),
        payoutMode: 'wallet',
        serviceMode: 'now',
        serviceIp: '',
        servicePort: '19999',
      },
      [coin],
      [coin],
      'testnet',
      defaultPayout,
    )
    expect(portWithoutIp.step3Error).toContain('IPv4')
  })

  it('renders loading, confirming, and fallback states on Step 2 when keyPreview is absent', () => {
    const loadingMarkup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        keyPreview: null,
        keyPreviewLoading: true,
        keyPreviewError: null,
      }),
    )
    expect(loadingMarkup).toContain(REGISTER_WIZARD_COPY.keyPreviewLoadingLabel)

    const confirmingMarkup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: makeCoin({ height: 0, confirmations: 0 }) }),
        keyPreview: null,
        keyPreviewLoading: false,
        keyPreviewError: null,
      }),
    )
    expect(confirmingMarkup).toContain(REGISTER_WIZARD_COPY.keyPreviewConfirmingLabel)

    const fallbackMarkup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: null }),
        keyPreview: null,
        keyPreviewLoading: false,
        keyPreviewError: 'List syncing',
      }),
    )
    expect(fallbackMarkup).toContain(REGISTER_WIZARD_COPY.walletDerivedFallbackLabel)
    expect(fallbackMarkup).toContain('List syncing')

    const existingKeyPreview = makePreview({ ownerKeyIndex: 2, votingKeyIndex: 2, operatorKeyIndex: 2 })
    const refreshingExistingKeysMarkup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        keyPreview: existingKeyPreview,
        keyPreviewLoading: true,
        keyPreviewError: null,
      }),
    )
    expect(refreshingExistingKeysMarkup).toContain(existingKeyPreview.ownerAddress)
    expect(refreshingExistingKeysMarkup).not.toContain(REGISTER_WIZARD_COPY.keyPreviewLoadingLabel)

    const confirmingLoadingMarkup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: makeCoin({ height: 0, confirmations: 0 }) }),
        keyPreview: null,
        keyPreviewLoading: true,
        keyPreviewError: null,
      }),
    )
    expect(confirmingLoadingMarkup).toContain(REGISTER_WIZARD_COPY.keyPreviewConfirmingLabel)
    expect(confirmingLoadingMarkup).not.toContain(REGISTER_WIZARD_COPY.keyPreviewLoadingLabel)
  })

  it('renders full Collateral address in Review and Done summary views', () => {
    const collateralAddr = makeDashAddress(140, 9)
    const reviewMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: makeCoin({ address: collateralAddr }) }),
        activeCollateral: `${'a'.repeat(64)}:0`,
        keyPreview: null,
        preview: makePreview(),
        previewLoading: false,
        previewError: null,
        customFeeError: null,
        fundedFeeOptions: [],
        onRetryPreview: () => {},
        password: '',
        onPasswordChange: () => {},
        passwordInvalid: false,
        broadcastError: null,
        busy: false,
        onSubmit: () => {},
      }),
    )
    expect(reviewMarkup).toContain(REGISTER_WIZARD_COPY.collateralAddressLabel)
    expect(reviewMarkup).toContain(collateralAddr)

    const result: MasternodeRegistrationResult = {
      proTxHash: 'f'.repeat(64),
      fee: 240n,
      peersAcked: 3,
    }
    const doneMarkup = renderWithTheme(
      React.createElement(RegisterWizardDone, {
        result,
        type: 'Regular',
        network: 'testnet',
        collateralAddress: collateralAddr,
        onViewNode: () => {},
        onDone: () => {},
      }),
    )
    expect(doneMarkup).toContain(REGISTER_WIZARD_COPY.collateralAddressLabel)
    expect(doneMarkup).toContain(collateralAddr)
    expect(doneMarkup).toContain(result.proTxHash)

    const doneFallbackMarkup = renderWithTheme(
      React.createElement(RegisterWizardDone, {
        result,
        type: 'Evo',
        network: 'testnet',
        collateralAddress: null,
        onViewNode: () => {},
        onDone: () => {},
      }),
    )
    expect(doneFallbackMarkup).toContain(REGISTER_WIZARD_COPY.collateralAddressLabel)
    expect(doneFallbackMarkup).toContain('—')
  })

  it('renders fee preview above confirming waiting state for unconfirmed coin and keeps normal preview errors', () => {
    const baseReviewProps = {
      ...sharedProps,
      activeCollateral: `${'a'.repeat(64)}:0`,
      keyPreview: null,
      preview: null,
      previewLoading: false,
      customFeeError: null,
      fundedFeeOptions: [],
      onRetryPreview: () => {},
      password: '',
      onPasswordChange: () => {},
      passwordInvalid: false,
      broadcastError: null,
      busy: false,
      onSubmit: () => {},
    }

    const unconfirmedPreview = makePreview({
      inputs: [{ role: 'feeInput', address: makeDashAddress(140, 25), amount: 500_000n, unit: 'duffs', reference: `${'b'.repeat(64)}:0` }],
      outputs: [{ role: 'change', address: makeDashAddress(140, 26), amount: 499_750n, unit: 'duffs', reference: null }],
      feeDuffs: 250n,
    })
    const unconfirmedMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        validation: makeValidation({ selectedCoin: makeCoin({ height: 0, confirmations: 0 }) }),
        preview: unconfirmedPreview,
        previewError: null,
      }),
    )
    expect(unconfirmedMarkup).toContain(REGISTER_MASTERNODE_COPY.confirmingBadge)
    expect(REGISTER_MASTERNODE_COPY.confirmingBadge).toBe('Pending')
    expect(unconfirmedMarkup).toContain('Pending')
    expect(unconfirmedMarkup).not.toContain('>Confirming<')
    expect(unconfirmedMarkup).toContain(REGISTER_MASTERNODE_COPY.networkFee)
    expect(unconfirmedMarkup).toContain(REGISTER_WIZARD_COPY.feeInputsLabel)
    expect(unconfirmedMarkup).toContain(REGISTER_WIZARD_COPY.changeOutputLabel)
    expect(unconfirmedMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(unconfirmedMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationDescription)
    expect(unconfirmedMarkup.indexOf(REGISTER_MASTERNODE_COPY.networkFee)).toBeLessThan(
      unconfirmedMarkup.indexOf(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle),
    )
    expect(unconfirmedMarkup).not.toContain(REGISTER_WIZARD_COPY.previewErrorTitle)
    expect(unconfirmedMarkup).not.toContain(REGISTER_WIZARD_COPY.authorizeLabel)

    const manualErrorMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        draft: {
          ...sharedProps.draft,
          collateralSource: 'manual',
          manualTxid: 'a'.repeat(64),
          manualVout: '0',
        },
        validation: makeValidation({ selectedCoin: null, manualOutpointMissingFromWallet: true }),
        previewError: 'Collateral needs a confirmation first before signing',
      }),
    )
    expect(manualErrorMarkup).toContain(REGISTER_MASTERNODE_COPY.confirmingBadge)
    expect(manualErrorMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(manualErrorMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationDescription)
    expect(manualErrorMarkup).not.toContain(REGISTER_WIZARD_COPY.previewErrorTitle)

    const normalErrorMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        previewError: 'Insufficient fee funds',
      }),
    )
    expect(normalErrorMarkup).toContain(REGISTER_WIZARD_COPY.previewErrorTitle)
    expect(normalErrorMarkup).toContain('Insufficient fee funds')
    expect(normalErrorMarkup).toContain(REGISTER_WIZARD_COPY.retryButton)
    expect(normalErrorMarkup).not.toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(normalErrorMarkup).not.toContain(REGISTER_MASTERNODE_COPY.confirmingBadge)

    const fallbackKeyPreview = makePreview({
      ownerAddress: makeDashAddress(140, 31),
      votingAddress: makeDashAddress(140, 32),
      operatorPublicKey: 'ef'.repeat(48),
    })
    const keyPreviewFallbackMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        keyPreview: fallbackKeyPreview,
        preview: null,
        previewError: null,
      }),
    )
    expect(keyPreviewFallbackMarkup).toContain(fallbackKeyPreview.ownerAddress)
    expect(keyPreviewFallbackMarkup).toContain(fallbackKeyPreview.votingAddress)
    expect(keyPreviewFallbackMarkup).toContain(fallbackKeyPreview.operatorPublicKey)

    const refreshingPreviewMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        preview: makePreview({ feeDuffs: 320n }),
        previewLoading: false,
        previewRefreshing: true,
        previewError: null,
      }),
    )
    expect(refreshingPreviewMarkup).toContain(REGISTER_MASTERNODE_COPY.networkFee)
    expect(refreshingPreviewMarkup).toContain(REGISTER_WIZARD_COPY.unsignedHexSummary)
    expect(refreshingPreviewMarkup).toContain(REGISTER_WIZARD_COPY.authorizeLabel)
    expect(refreshingPreviewMarkup).not.toContain(REGISTER_WIZARD_COPY.previewLoadingLabel)

    const confirmingRefreshingMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        preview: null,
        previewLoading: false,
        previewRefreshing: true,
        previewError: 'Collateral needs a confirmation first',
      }),
    )
    expect(confirmingRefreshingMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(confirmingRefreshingMarkup).not.toContain(REGISTER_WIZARD_COPY.previewLoadingLabel)

    const derivedNodeId = 'de'.repeat(20)
    const networkProps = {
      ...sharedProps,
      keyPreview: null,
      keyPreviewLoading: false,
      keyPreviewError: null,
      platformNodeIdMode: 'wallet' as const,
      derivedPlatformNodeId: derivedNodeId,
      platformNodeIdLoading: false,
      platformNodeIdError: null,
      onPlatformNodeIdChange: () => {},
      onUseWalletPlatformNodeId: () => {},
    }
    const evoNetworkWalletMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...networkProps,
        draft: { ...sharedProps.draft, type: 'Evo', platformNodeId: derivedNodeId },
      }),
    )
    expect(evoNetworkWalletMarkup).toContain(REGISTER_WIZARD_COPY.walletDerivedValue)
    expect(evoNetworkWalletMarkup.replace(/&#x27;/g, "'")).toContain(REGISTER_WIZARD_COPY.platformNodeIdWalletNote)
    expect(evoNetworkWalletMarkup).not.toContain(REGISTER_WIZARD_COPY.useWalletPlatformNodeIdButton)

    const evoNetworkCustomMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...networkProps,
        platformNodeIdMode: 'external',
        draft: { ...sharedProps.draft, type: 'Evo', platformNodeId: 'fa'.repeat(20) },
      }),
    )
    expect(evoNetworkCustomMarkup).toContain(REGISTER_WIZARD_COPY.useWalletPlatformNodeIdButton)
    expect(evoNetworkCustomMarkup).not.toContain(REGISTER_WIZARD_COPY.walletDerivedValue)

    const evoNetworkExternalEchoMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...networkProps,
        platformNodeIdMode: 'external',
        draft: { ...sharedProps.draft, type: 'Evo', platformNodeId: derivedNodeId },
      }),
    )
    expect(evoNetworkExternalEchoMarkup).not.toContain(REGISTER_WIZARD_COPY.walletDerivedValue)
    expect(evoNetworkExternalEchoMarkup).toContain(REGISTER_WIZARD_COPY.useWalletPlatformNodeIdButton)

    const deriveError = 'No unused platform node key in this wallet: re-enter the wallet password to derive more'
    const evoNetworkDeriveErrorMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...networkProps,
        derivedPlatformNodeId: null,
        platformNodeIdError: deriveError,
        draft: { ...sharedProps.draft, type: 'Evo', platformNodeId: '' },
      }),
    )
    expect(evoNetworkDeriveErrorMarkup).toContain(REGISTER_WIZARD_COPY.platformNodeIdDeriveErrorTitle)
    expect(evoNetworkDeriveErrorMarkup).toContain(deriveError)
    expect(evoNetworkDeriveErrorMarkup).not.toContain(REGISTER_WIZARD_COPY.walletDerivedValue)

    const evoNetworkExternalErrorMarkup = renderWithTheme(
      React.createElement(RegisterStepNetwork, {
        ...networkProps,
        platformNodeIdMode: 'external',
        derivedPlatformNodeId: null,
        platformNodeIdError: deriveError,
        draft: { ...sharedProps.draft, type: 'Evo', platformNodeId: 'fa'.repeat(20) },
      }),
    )
    expect(evoNetworkExternalErrorMarkup).not.toContain(REGISTER_WIZARD_COPY.platformNodeIdDeriveErrorTitle)

    const evoReviewFallbackMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        draft: {
          ...sharedProps.draft,
          type: 'Evo',
          platformNodeId: '',
        },
        keyPreview: makePreview({ type: 'Evo', platformNodeId: derivedNodeId }),
        preview: null,
        previewError: null,
      }),
    )
    expect(evoReviewFallbackMarkup).toContain(derivedNodeId)

    const zeroConfHeightMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        validation: makeValidation({ selectedCoin: makeCoin({ height: 150, confirmations: 0 }) }),
        preview: unconfirmedPreview,
        previewError: null,
      }),
    )
    expect(zeroConfHeightMarkup).toContain(REGISTER_MASTERNODE_COPY.confirmingBadge)
    expect(zeroConfHeightMarkup).toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(zeroConfHeightMarkup).not.toContain(REGISTER_WIZARD_COPY.authorizeLabel)

    const manualResolvedPreviewMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...baseReviewProps,
        draft: {
          ...sharedProps.draft,
          collateralSource: 'manual',
          manualTxid: 'a'.repeat(64),
          manualVout: '0',
        },
        validation: makeValidation({
          selectedCoin: null,
          manualOutpointMissingFromWallet: true,
          dto: {
            type: 'Regular',
            collateral: { txid: 'a'.repeat(64), vout: 0 },
            serviceAddress: null,
            payoutAddress: defaultPayout,
            operatorReward: 0,
            ownerAddress: null,
            votingAddress: null,
            operatorPublicKey: null,
            platformNodeId: null,
            platformP2PPort: null,
            platformHttpPort: null,
          },
        }),
        preview: unconfirmedPreview,
        previewError: null,
      }),
    )
    expect(manualResolvedPreviewMarkup).toContain(REGISTER_MASTERNODE_COPY.confirmingBadge)
    expect(manualResolvedPreviewMarkup).toContain(REGISTER_WIZARD_COPY.manualCollateralUnverifiedTitle)
    expect(manualResolvedPreviewMarkup.replace(/&#x27;/g, "'")).toContain(REGISTER_WIZARD_COPY.manualCollateralUnverifiedDescription)
    expect(manualResolvedPreviewMarkup).not.toContain(REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle)
    expect(manualResolvedPreviewMarkup).not.toContain(REGISTER_WIZARD_COPY.authorizeLabel)
  })

  it('hides the UTXO list in Auto-select mode and expands it in Manual mode even when an exact collateral is selected', () => {
    const exactAddr = makeDashAddress(140, 4)
    const spendableAddr = makeDashAddress(140, 5)
    const exactLocked = makeCoin({
      txid: 'b'.repeat(64),
      vout: 0,
      address: exactAddr,
      satoshis: 100_000_000_000n,
      isLocked: true,
    })
    const spendable = makeCoin({
      txid: 'c'.repeat(64),
      vout: 1,
      address: spendableAddr,
      satoshis: 120_000_000_000n,
      isLocked: false,
    })

    const combineAutoMarkup = renderWithTheme(
      React.createElement(PrepareCollateralSection, {
        walletId: 'w1',
        type: 'Regular',
        network: 'testnet',
        utxos: [exactLocked, spendable],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: null,
        preparedOutpoint: null,
        coinMode: 'auto',
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      }),
    )

    expect(combineAutoMarkup).not.toContain('max-h-[600px]')
    expect(combineAutoMarkup.split(MASTERNODE_COLLATERAL_PREP_COPY.selectedInputsLabel).length - 1).toBe(1)
    expect(combineAutoMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.summarySection)
    expect(combineAutoMarkup).toContain('Auto-select')
    expect(combineAutoMarkup).toContain('Manual')

    const exactAutoMarkup = renderWithTheme(
      React.createElement(PrepareCollateralSection, {
        walletId: 'w1',
        type: 'Regular',
        network: 'testnet',
        utxos: [exactLocked, spendable],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: `${exactLocked.txid}:${exactLocked.vout}`,
        preparedOutpoint: null,
        coinMode: 'auto',
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      }),
    )

    expect(exactAutoMarkup).not.toContain('max-h-[600px]')
    expect(exactAutoMarkup).toContain('Auto-select')
    expect(exactAutoMarkup).toContain('Manual')
    expect(exactAutoMarkup).not.toContain(exactAddr)
    expect(exactAutoMarkup).not.toContain(spendableAddr)
    expect(exactAutoMarkup).not.toContain(MASTERNODE_COLLATERAL_PREP_COPY.selectAllButton)
    expect(exactAutoMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.exactSelectedReadyTitle)

    const exactManualMarkup = renderWithTheme(
      React.createElement(PrepareCollateralSection, {
        walletId: 'w1',
        type: 'Regular',
        network: 'testnet',
        utxos: [exactLocked, spendable],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: `${exactLocked.txid}:${exactLocked.vout}`,
        preparedOutpoint: null,
        coinMode: 'manual',
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      }),
    )

    expect(exactManualMarkup).toContain('max-h-[600px]')
    expect(exactManualMarkup).toContain('Auto-select')
    expect(exactManualMarkup).toContain('Manual')
    expect(exactManualMarkup).toContain(exactAddr)
    expect(exactManualMarkup).toContain(spendableAddr)
    expect(exactManualMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.selectedInputsLabel)
    expect(exactManualMarkup).toContain(`1 · ${davToDash(100_000_000_000n)} ${DASH_UNIT}`)
    expect(exactManualMarkup).toContain('dash-text-default')
    expect(exactManualMarkup).toContain('viewBox="0 0 8 10"')

    const unconfirmedExact = makeCoin({
      txid: 'd'.repeat(64),
      vout: 0,
      address: makeDashAddress(140, 6),
      satoshis: 100_000_000_000n,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    const unconfirmedAutoMarkup = renderWithTheme(
      React.createElement(PrepareCollateralSection, {
        walletId: 'w1',
        type: 'Regular',
        network: 'testnet',
        utxos: [unconfirmedExact, spendable],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: `${unconfirmedExact.txid}:${unconfirmedExact.vout}`,
        preparedOutpoint: null,
        coinMode: 'auto',
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      }),
    )
    expect(unconfirmedAutoMarkup).not.toContain('max-h-[600px]')
    expect(unconfirmedAutoMarkup).toContain(REGISTER_MASTERNODE_COPY.confirmingCollateralTitle)
    expect(unconfirmedAutoMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.exactSelectedReadyTitle)
    expect(unconfirmedAutoMarkup).not.toContain(unconfirmedExact.address)
    expect(unconfirmedAutoMarkup).not.toContain(spendableAddr)

    const unconfirmedManualMarkup = renderWithTheme(
      React.createElement(PrepareCollateralSection, {
        walletId: 'w1',
        type: 'Regular',
        network: 'testnet',
        utxos: [unconfirmedExact, spendable],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: `${unconfirmedExact.txid}:${unconfirmedExact.vout}`,
        preparedOutpoint: null,
        coinMode: 'manual',
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      }),
    )
    expect(MASTERNODE_COLLATERAL_PREP_COPY.confirmingCoinBadge).toBe('Pending')
    expect(unconfirmedManualMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.confirmingCoinBadge)
    expect(unconfirmedManualMarkup).toContain(MASTERNODE_COLLATERAL_PREP_COPY.exactSelectedReadyTitle)
    expect(unconfirmedManualMarkup).not.toContain(MASTERNODE_COLLATERAL_PREP_COPY.submitButton)
    expect(unconfirmedManualMarkup).not.toContain('>Confirming<')
  })
})

describe('Collateral locking hooks in PrepareCollateralSection and RegisterMasternodeWizard', () => {
  const flushPromises = async (): Promise<void> => {
    for (let i = 0; i < 8; i++) await Promise.resolve()
  }

  function createHookHarness() {
    return {
      stateIndex: 0,
      states: [] as unknown[],
      refIndex: 0,
      refs: [] as { current: unknown }[],
      effectIndex: 0,
      effects: [] as { deps: unknown[] | undefined; cleanup?: (() => void) | void }[],
      pendingEffects: [] as (() => void)[],
      resetRender() {
        this.stateIndex = 0
        this.refIndex = 0
        this.effectIndex = 0
      },
      resetAll() {
        this.resetRender()
        this.states = []
        this.refs = []
        this.effects = []
        this.pendingEffects = []
      },
    }
  }

  function depsChanged(prev: unknown[] | undefined, next: unknown[] | undefined): boolean {
    if (prev == null || next == null) return true
    if (prev.length !== next.length) return true
    return next.some((item, idx) => !Object.is(item, prev[idx]))
  }

  function setupMockedReact(harness: ReturnType<typeof createHookHarness>) {
    vi.doMock('react', async importOriginal => {
      const actual = await importOriginal<typeof import('react')>()
      return {
        ...actual,
        useState: <T,>(initial: T) => {
          const idx = harness.stateIndex++
          if (!(idx in harness.states)) {
            harness.states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial
          }
          return [
            harness.states[idx],
            (update: T | ((prev: T) => T)) => {
              harness.states[idx] = typeof update === 'function'
                ? (update as (prev: T) => T)(harness.states[idx] as T)
                : update
            },
          ]
        },
        useRef: <T,>(initial: T) => {
          const idx = harness.refIndex++
          if (!(idx in harness.refs)) harness.refs[idx] = { current: initial }
          return harness.refs[idx]
        },
        useMemo: <T,>(factory: () => T) => factory(),
        useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
          const idx = harness.effectIndex++
          const prev = harness.effects[idx]
          if (!prev || depsChanged(prev.deps, deps)) {
            harness.pendingEffects.push(() => {
              if (prev?.cleanup) prev.cleanup()
              const cleanup = fn()
              harness.effects[idx] = { deps, cleanup }
            })
          }
        },
      }
    })
  }

  function collectElements(node: React.ReactNode): React.ReactElement<Record<string, unknown>>[] {
    if (Array.isArray(node)) return node.flatMap(collectElements)
    if (!React.isValidElement<Record<string, unknown>>(node)) return []
    return [node, ...collectElements(node.props.children as React.ReactNode)]
  }

  beforeEach(() => {
    vi.resetModules()
    vi.doUnmock('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection')
  })

  afterAll(() => {
    vi.resetModules()
  })

  it('locks exact collateral UTXO on CheckRow selection and on collateral transfer submit', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const setUtxoLocked = vi.fn().mockResolvedValue(undefined)
    const verifyWalletPassword = vi.fn().mockResolvedValue(true)
    const estimateFee = vi.fn().mockResolvedValue({ feeDuffs: 500n })
    const sendTransaction = vi.fn().mockResolvedValue({ txid: 'e'.repeat(64) })
    const targetAddr = makeDashAddress(140, 22)
    const createdTxid = 'e'.repeat(64)
    const getUtxos = vi.fn().mockResolvedValue([
      makeCoin({ txid: createdTxid, vout: 1, address: targetAddr, satoshis: 100_000_000_000n, isLocked: false }),
      makeCoin({ txid: createdTxid, vout: 0, address: makeDashAddress(140, 23), satoshis: 5_000_000_000n, isLocked: false }),
    ])
    const refreshAddresses = vi.fn().mockResolvedValue(undefined)
    const invalidateAsyncCache = vi.fn()

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked,
        verifyWalletPassword,
        estimateFee,
        sendTransaction,
        getUtxos,
        addWalletAddress: vi.fn().mockResolvedValue(targetAddr),
      },
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache }))
    vi.doMock('@renderer/hooks/useReceiveRequests', () => ({
      addReceiveRequest: vi.fn().mockResolvedValue(undefined),
      deleteReceiveRequest: vi.fn().mockResolvedValue(undefined),
    }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/components/ui/CheckRow', () => ({ default: 'mock-check-row' }))
    vi.doMock('@renderer/components/ui/PasswordField', () => ({ default: 'mock-password-field' }))
    vi.doMock('@renderer/components/dash-ui-kit-extended', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/components/dash-ui-kit-extended')>()),
      Button: 'mock-button',
    }))

    const { default: MockedPrepareCollateralSection } = await import('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection')

    const exactCoin = makeCoin({ txid: 'a'.repeat(64), vout: 0, address: makeDashAddress(140, 20), satoshis: 100_000_000_000n })
    const largeCoin = makeCoin({ txid: 'b'.repeat(64), vout: 0, address: makeDashAddress(140, 21), satoshis: 150_000_000_000n })
    const onSelectExactOutpoint = vi.fn()
    const onRetryUtxos = vi.fn()
    const onPrepared = vi.fn()

    const baseProps = {
      walletId: 'wallet-1',
      type: 'Regular' as const,
      network: 'testnet' as const,
      utxos: [exactCoin, largeCoin],
      receiving: [{
        walletId: 'wallet-1',
        accountId: 0,
        address: targetAddr,
        derivationPath: "m/44'/1'/0'/0/0",
        index: 0,
        isChange: 0 as const,
        isUsed: false,
        balance: 0n,
        txCount: 0,
        label: null,
        usdBalance: null,
      }],
      requests: [],
      claimedAddresses: new Set<string>(),
      labelsByAddress: new Map<string, string>(),
      badgeFor: () => undefined,
      addressesLoading: false,
      addressesError: null,
      onRetryAddresses: () => {},
      activeExactOutpoint: null,
      preparedOutpoint: null,
      utxosLoading: false,
      utxosError: null,
      onRetryUtxos,
      onSelectExactOutpoint,
      onStartCombineMode: () => {},
      onPrepared,
    }

    const renderSection = () => {
      harness.resetRender()
      return MockedPrepareCollateralSection(baseProps)
    }

    let tree = renderSection()
    expect(collectElements(tree).filter(el => el.type === 'mock-check-row')).toHaveLength(0)
    const autoModeControl = collectElements(tree).find(el => el.props.ariaLabel === MASTERNODE_COLLATERAL_PREP_COPY.coinModeAriaLabel)!
    ;(autoModeControl.props.onChange as (mode: string) => void)('manual')
    tree = renderSection()
    const checkRows = collectElements(tree).filter(el => el.type === 'mock-check-row')
    const exactRow = checkRows.find(el => String(el.props.label).includes(exactCoin.txid))
    expect(exactRow).toBeDefined()
    ;(exactRow!.props.onChange as (checked: boolean) => void)(true)
    await flushPromises()

    expect(onSelectExactOutpoint).toHaveBeenCalledWith(`${exactCoin.txid}:0`)
    expect(setUtxoLocked).toHaveBeenCalledWith('wallet-1', exactCoin.txid, 0, true)
    expect(invalidateAsyncCache).toHaveBeenCalledWith('receiveAddress', 'wallet-1')
    expect(onRetryUtxos).toHaveBeenCalledTimes(1)

    const manualModeControl = collectElements(tree).find(el => el.props.ariaLabel === MASTERNODE_COLLATERAL_PREP_COPY.coinModeAriaLabel)!
    ;(manualModeControl.props.onChange as (mode: string) => void)('auto')
    tree = renderSection()
    expect(collectElements(tree).filter(el => el.type === 'mock-check-row')).toHaveLength(0)

    setUtxoLocked.mockClear()
    invalidateAsyncCache.mockClear()

    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()

    tree = renderSection()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()

    tree = renderSection()
    const pwField = collectElements(tree).find(el => el.type === 'mock-password-field')!
    ;(pwField.props.onChange as (value: string) => void)('secret')

    tree = renderSection()
    const submitBtn = collectElements(tree).find(
      el => el.type === 'mock-button' && el.props.children === MASTERNODE_COLLATERAL_PREP_COPY.submitButton,
    )!
    expect(submitBtn.props.disabled).toBe(false)
    await (submitBtn.props.onClick as () => Promise<void> | void)()
    await flushPromises()

    expect(setUtxoLocked).toHaveBeenCalledWith('wallet-1', createdTxid, 1, true)
    expect(onPrepared).toHaveBeenCalledWith(`${createdTxid}:1`, [
      expect.objectContaining({ txid: createdTxid, vout: 1, isLocked: true }),
      expect.objectContaining({ txid: createdTxid, vout: 0, isLocked: false }),
    ])
  })

  it('locks selected collateral UTXO when advancing past Step 1 and on broadcast in RegisterMasternodeWizard', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const selectedCoin = makeCoin({ txid: 'c'.repeat(64), vout: 1, address: makeDashAddress(140, 30) })
    const preview = makePreview({ collateral: { txid: selectedCoin.txid, vout: selectedCoin.vout } })
    const setUtxoLocked = vi.fn().mockResolvedValue(undefined)
    const retryUtxos = vi.fn()
    const refreshAddresses = vi.fn().mockResolvedValue(undefined)
    const invalidateAsyncCache = vi.fn()
    const refreshMasternodes = vi.fn().mockResolvedValue(undefined)
    const refreshBalance = vi.fn().mockResolvedValue(undefined)
    const signAndBroadcastMasternodeRegistration = vi.fn().mockResolvedValue({
      proTxHash: 'd'.repeat(64),
      fee: 240n,
      peersAcked: 3,
    })

    const initialDraft = createInitialRegisterDraft('testnet')
    const wizardState = {
      ...createInitialRegisterWizardState('testnet', true),
      step: 1,
      draft: {
        ...initialDraft,
        collateralSource: 'prepare' as const,
        selectedCollateral: `${selectedCoin.txid}:${selectedCoin.vout}`,
        payoutMode: 'wallet' as const,
      },
    }

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked,
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        previewMasternodeRegistration: vi.fn().mockResolvedValue(preview),
        getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
        signAndBroadcastMasternodeRegistration,
      },
    }))
    vi.doMock('@renderer/contexts/AuthContext', () => ({ useAuth: () => ({ status: { network: 'testnet' } }) }))
    vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
      useWalletUtxos: () => ({ utxos: [selectedCoin], loading: false, error: null, retry: retryUtxos }),
    }))
    vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
      useWalletAddressOptions: () => ({
        options: [],
        receiving: [],
        change: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        defaultPayoutAddress: makeDashAddress(140, 31),
        badgeFor: () => undefined,
        loading: false,
        err: null,
        retry: () => {},
      }),
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache }))
    vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance }))
    vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
      getOrCreateRegisterWizardState: () => wizardState,
      saveRegisterWizardState: () => {},
      clearRegisterWizardDraft: () => {},
    }))
    vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
    vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
      RegisterStepAddresses: 'mock-step-addresses',
      RegisterStepCollateral: 'mock-step-collateral',
      RegisterStepNetwork: 'mock-step-network',
      RegisterStepNodeType: 'mock-step-node-type',
      RegisterStepReview: 'mock-step-review',
      RegisterWizardDone: 'mock-wizard-done',
    }))

    const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')

    const renderWizard = () => {
      harness.resetRender()
      return MockedRegisterMasternodeWizard({
        walletId: 'wallet-1',
        onBack: () => {},
        onOpenNode: () => {},
      })
    }

    let tree = renderWizard()
    let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(0)
    await flushPromises()
    expect(setUtxoLocked).not.toHaveBeenCalled()

    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(1)
    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(2)
    await flushPromises()

    expect(setUtxoLocked).toHaveBeenCalledWith('wallet-1', selectedCoin.txid, selectedCoin.vout, true)
    expect(retryUtxos).toHaveBeenCalledTimes(1)

    setUtxoLocked.mockClear()

    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(4)
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()

    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    const stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    ;(stepsProp[4].content.props.onPasswordChange as (value: string) => void)('secret')

    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    await (wizardEl.props.onSubmit as () => Promise<void> | void)()
    await flushPromises()

    expect(signAndBroadcastMasternodeRegistration).toHaveBeenCalled()
    expect(setUtxoLocked).toHaveBeenCalledWith('wallet-1', selectedCoin.txid, selectedCoin.vout, true)
    expect(refreshMasternodes).toHaveBeenCalledWith('wallet-1')
    expect(refreshBalance).toHaveBeenCalledWith('wallet-1')
  })

  it('polls UTXOs while collateral is confirming on Step 4 and unlocks preview automatically once confirmed', async () => {
    vi.useFakeTimers()
    try {
      const harness = createHookHarness()
      setupMockedReact(harness)

      const unconfirmedCoin = makeCoin({
        txid: 'e'.repeat(64),
        vout: 0,
        address: makeDashAddress(140, 40),
        height: 0,
        confirmations: 0,
      })
      let currentUtxos = [unconfirmedCoin]
      const preview = makePreview({ collateral: { txid: unconfirmedCoin.txid, vout: unconfirmedCoin.vout } })
      const previewMasternodeRegistration = vi.fn().mockResolvedValue(preview)
      const retryUtxos = vi.fn()
      const useWalletUtxosCalls: Array<number | undefined> = []

      const initialDraft = createInitialRegisterDraft('testnet')
      const wizardState = {
        ...createInitialRegisterWizardState('testnet', true),
        step: 4,
        draft: {
          ...initialDraft,
          collateralSource: 'prepare' as const,
          selectedCollateral: `${unconfirmedCoin.txid}:${unconfirmedCoin.vout}`,
          payoutMode: 'wallet' as const,
        },
      }

      vi.doMock('@renderer/api', () => ({
        API: {
          setUtxoLocked: vi.fn().mockResolvedValue(undefined),
          verifyWalletPassword: vi.fn().mockResolvedValue(true),
          previewMasternodeRegistration,
          getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
          signAndBroadcastMasternodeRegistration: vi.fn(),
        },
      }))
      vi.doMock('@renderer/contexts/AuthContext', () => ({
        useAuth: () => ({ status: { network: 'testnet', walletDataRevision: 7 } }),
      }))
      vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
        useWalletUtxos: (refreshKey?: number) => {
          useWalletUtxosCalls.push(refreshKey)
          return { utxos: currentUtxos, loading: false, error: null, retry: retryUtxos }
        },
      }))
      vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
        useWalletAddressOptions: () => ({
          options: [],
          receiving: [],
          change: [],
          requests: [],
          claimedAddresses: new Set<string>(),
          labelsByAddress: new Map<string, string>(),
          defaultPayoutAddress: makeDashAddress(140, 41),
          badgeFor: () => undefined,
          loading: false,
          err: null,
          retry: () => {},
        }),
      }))
      vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
      vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
        ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
        getOrCreateRegisterWizardState: () => wizardState,
        saveRegisterWizardState: () => {},
        clearRegisterWizardDraft: () => {},
      }))
      vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
      vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
      vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
        RegisterStepAddresses: 'mock-step-addresses',
        RegisterStepCollateral: 'mock-step-collateral',
        RegisterStepNetwork: 'mock-step-network',
        RegisterStepNodeType: 'mock-step-node-type',
        RegisterStepReview: 'mock-step-review',
        RegisterWizardDone: 'mock-wizard-done',
      }))

      const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')

      const renderWizard = () => {
        harness.resetRender()
        return MockedRegisterMasternodeWizard({
          walletId: 'wallet-1',
          onBack: () => {},
          onOpenNode: () => {},
        })
      }

      let tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      tree = renderWizard()

      let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      let stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(useWalletUtxosCalls).toContain(7)
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)
      expect(stepsProp[4].content.props.preview).toEqual(preview)
      expect(wizardEl.props.submitLabel).toBe(REGISTER_WIZARD_COPY.submitAwaitingConfirmation)
      expect(wizardEl.props.submitDisabled).toBe(true)

      await vi.advanceTimersByTimeAsync(COLLATERAL_CONFIRMATION_POLL_MS)
      expect(retryUtxos).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(COLLATERAL_CONFIRMATION_POLL_MS)
      expect(retryUtxos).toHaveBeenCalledTimes(2)

      currentUtxos = [{ ...unconfirmedCoin, height: 200, confirmations: 1 }]
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()

      tree = renderWizard()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      expect(previewMasternodeRegistration.mock.calls.length).toBeGreaterThanOrEqual(2)
      expect(wizardEl.props.submitLabel).toBe(REGISTER_WIZARD_COPY.submit)

      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      ;(stepsProp[4].content.props.onPasswordChange as (value: string) => void)('secret')
      tree = renderWizard()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      expect(wizardEl.props.submitDisabled).toBe(false)

      await vi.advanceTimersByTimeAsync(COLLATERAL_CONFIRMATION_POLL_MS * 2)
      expect(retryUtxos).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not re-derive keys across steps or unrelated edits and keeps Step 4 confirmation alerts steady during polling', async () => {
    vi.useFakeTimers()
    try {
      const harness = createHookHarness()
      setupMockedReact(harness)

      const coin = makeCoin({ txid: 'f'.repeat(64), vout: 0, address: makeDashAddress(140, 50) })
      const preview = makePreview({ collateral: { txid: coin.txid, vout: coin.vout } })
      let resolvePendingPreview: ((value: MasternodeRegistrationPreviewDto) => void) | null = null
      let rejectPendingPreview: ((reason?: unknown) => void) | null = null
      let callCount = 0
      const previewMasternodeRegistration = vi.fn().mockImplementation(() => {
        callCount += 1
        if (callCount >= 2) {
          return new Promise<MasternodeRegistrationPreviewDto>((resolve, reject) => {
            resolvePendingPreview = resolve
            rejectPendingPreview = reject
          })
        }
        return Promise.resolve(preview)
      })

      const initialDraft = createInitialRegisterDraft('testnet')
      const wizardState = {
        ...createInitialRegisterWizardState('testnet', true),
        step: 1,
        draft: {
          ...initialDraft,
          collateralSource: 'prepare' as const,
          selectedCollateral: `${coin.txid}:${coin.vout}`,
          payoutMode: 'wallet' as const,
        },
      }

      vi.doMock('@renderer/api', () => ({
        API: {
          setUtxoLocked: vi.fn().mockResolvedValue(undefined),
          verifyWalletPassword: vi.fn().mockResolvedValue(true),
          previewMasternodeRegistration,
          getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
          signAndBroadcastMasternodeRegistration: vi.fn(),
        },
      }))
      vi.doMock('@renderer/contexts/AuthContext', () => ({
        useAuth: () => ({ status: { network: 'testnet', walletDataRevision: 1 } }),
      }))
      vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
        useWalletUtxos: () => ({ utxos: [coin], loading: false, error: null, retry: vi.fn() }),
      }))
      vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
        useWalletAddressOptions: () => ({
          options: [],
          receiving: [],
          change: [],
          requests: [],
          claimedAddresses: new Set<string>(),
          labelsByAddress: new Map<string, string>(),
          defaultPayoutAddress: makeDashAddress(140, 51),
          badgeFor: () => undefined,
          loading: false,
          err: null,
          retry: () => {},
        }),
      }))
      vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
      vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
        ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
        getOrCreateRegisterWizardState: () => wizardState,
        saveRegisterWizardState: () => {},
        clearRegisterWizardDraft: () => {},
      }))
      vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
      vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
      vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
        RegisterStepAddresses: 'mock-step-addresses',
        RegisterStepCollateral: 'mock-step-collateral',
        RegisterStepNetwork: 'mock-step-network',
        RegisterStepNodeType: 'mock-step-node-type',
        RegisterStepReview: 'mock-step-review',
        RegisterWizardDone: 'mock-wizard-done',
      }))

      const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')

      const renderWizard = () => {
        harness.resetRender()
        return MockedRegisterMasternodeWizard({
          walletId: 'wallet-1',
          onBack: () => {},
          onOpenNode: () => {},
        })
      }

      let tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)

      tree = renderWizard()
      let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      ;(wizardEl.props.onStepChange as (nextStep: number) => void)(2)
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)

      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      let stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      ;(stepsProp[2].content.props.updateDraft as (patch: Partial<RegisterWizardDraft>) => void)({
        payoutMode: 'external',
        payoutAddress: makeDashAddress(140, 52),
        operatorRewardPercent: '5',
      })
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)

      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      ;(wizardEl.props.onStepChange as (nextStep: number) => void)(3)
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)

      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      ;(wizardEl.props.onStepChange as (nextStep: number) => void)(4)
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(2)

      rejectPendingPreview!(new Error('Collateral needs a confirmation first'))
      await flushPromises()
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(stepsProp[4].content.props.previewError).toBe('Collateral needs a confirmation first')
      expect(stepsProp[4].content.props.previewLoading).toBe(false)

      await vi.advanceTimersByTimeAsync(COLLATERAL_CONFIRMATION_POLL_MS)
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      expect(previewMasternodeRegistration).toHaveBeenCalledTimes(3)

      tree = renderWizard()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(stepsProp[4].content.props.previewLoading).toBe(false)
      expect(stepsProp[4].content.props.previewRefreshing).toBe(true)
      expect(stepsProp[4].content.props.previewError).toBe('Collateral needs a confirmation first')

      resolvePendingPreview!(preview)
      await flushPromises()
      tree = renderWizard()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(stepsProp[4].content.props.previewLoading).toBe(false)
      expect(stepsProp[4].content.props.previewRefreshing).toBe(false)
      expect(stepsProp[4].content.props.previewError).toBeNull()
      expect(stepsProp[4].content.props.preview).toEqual(preview)
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves prepared unconfirmed collateral selection in RegisterMasternodeWizard even when live utxos lag', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const existingConfirmed = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 60) })
    const preparedTxid = '2'.repeat(64)
    const preparedAddress = makeDashAddress(140, 61)
    const preparedCoin = makeCoin({
      txid: preparedTxid,
      vout: 1,
      address: preparedAddress,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    let liveUtxos = [existingConfirmed]
    const initialDraft = createInitialRegisterDraft('testnet')
    const wizardState = {
      ...createInitialRegisterWizardState('testnet', true),
      step: 1,
      draft: {
        ...initialDraft,
        collateralSource: 'prepare' as const,
        selectedCollateral: COMBINE_COLLATERAL_SELECTION,
      },
    }

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: vi.fn().mockResolvedValue(undefined),
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        previewMasternodeRegistration: vi.fn().mockResolvedValue(makePreview()),
        getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
        signAndBroadcastMasternodeRegistration: vi.fn(),
      },
    }))
    vi.doMock('@renderer/contexts/AuthContext', () => ({
      useAuth: () => ({ status: { network: 'testnet', walletDataRevision: 1 } }),
    }))
    vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
      useWalletUtxos: () => ({ utxos: liveUtxos, loading: false, error: null, retry: vi.fn() }),
    }))
    vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
      useWalletAddressOptions: () => ({
        options: [],
        receiving: [],
        change: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        defaultPayoutAddress: makeDashAddress(140, 62),
        badgeFor: () => undefined,
        loading: false,
        err: null,
        retry: () => {},
      }),
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
      getOrCreateRegisterWizardState: () => wizardState,
      saveRegisterWizardState: () => {},
      clearRegisterWizardDraft: () => {},
    }))
    vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
    vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection', () => ({
      default: 'mock-prepare-collateral-section',
    }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
      RegisterStepAddresses: 'mock-step-addresses',
      RegisterStepCollateral: 'mock-step-collateral',
      RegisterStepNetwork: 'mock-step-network',
      RegisterStepNodeType: 'mock-step-node-type',
      RegisterStepReview: 'mock-step-review',
      RegisterWizardDone: 'mock-wizard-done',
    }))

    const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')

    const renderWizard = () => {
      harness.resetRender()
      return MockedRegisterMasternodeWizard({
        walletId: 'wallet-1',
        onBack: () => {},
        onOpenNode: () => {},
      })
    }

    let tree = renderWizard()
    let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    let stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    const prepEl = stepsProp[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>
    ;(prepEl.props.onPrepared as (outpoint: string, refreshedUtxos: SelectableUtxo[]) => void)(
      `${preparedTxid}:1`,
      [preparedCoin],
    )

    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect(stepsProp[1].content.props.activeCollateral).toBe(`${preparedTxid}:1`)
    expect((stepsProp[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>).props.activeExactOutpoint).toBe(`${preparedTxid}:1`)

    liveUtxos = [existingConfirmed, preparedCoin]
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect(stepsProp[1].content.props.activeCollateral).toBe(`${preparedTxid}:1`)
  })

  it('preserves manual UTXO selection and empty Clear state across Manual -> Auto-select -> Manual switches', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const targetAddr = makeDashAddress(140, 70)
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 71), satoshis: 80_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 72), satoshis: 50_000_000_000n })
    const coinC = makeCoin({ txid: '3'.repeat(64), vout: 0, address: makeDashAddress(140, 73), satoshis: 20_000_000_000n })

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: vi.fn().mockResolvedValue(undefined),
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        estimateFee: vi.fn().mockResolvedValue({ feeDuffs: 500n }),
        sendTransaction: vi.fn(),
        getUtxos: vi.fn().mockResolvedValue([]),
        addWalletAddress: vi.fn().mockResolvedValue(targetAddr),
      },
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useReceiveRequests', () => ({
      addReceiveRequest: vi.fn().mockResolvedValue(undefined),
      deleteReceiveRequest: vi.fn().mockResolvedValue(undefined),
    }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/components/ui/CheckRow', () => ({ default: 'mock-check-row' }))
    vi.doMock('@renderer/components/ui/PasswordField', () => ({ default: 'mock-password-field' }))
    vi.doMock('@renderer/components/dash-ui-kit-extended', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/components/dash-ui-kit-extended')>()),
      Button: 'mock-button',
    }))

    const { default: MockedPrepareCollateralSection } = await import('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection')

    let controlledMode: 'auto' | 'manual' = 'auto'
    let controlledManualKeys: string[] | null = null
    const renderSection = () => {
      harness.resetRender()
      return MockedPrepareCollateralSection({
        walletId: 'wallet-1',
        type: 'Regular',
        network: 'testnet',
        utxos: [coinA, coinB, coinC],
        receiving: [{
          walletId: 'wallet-1',
          accountId: 0,
          address: targetAddr,
          derivationPath: "m/44'/1'/0'/0/0",
          index: 0,
          isChange: 0,
          isUsed: false,
          balance: 0n,
          txCount: 0,
          label: null,
          usdBalance: null,
        }],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: null,
        preparedOutpoint: null,
        coinMode: controlledMode,
        onCoinModeChange: nextMode => { controlledMode = nextMode },
        manualKeys: controlledManualKeys,
        onManualKeysChange: updater => {
          controlledManualKeys = typeof updater === 'function' ? updater(controlledManualKeys) : updater
        },
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      })
    }

    let tree = renderSection()
    const modeControl = () => collectElements(tree).find(el => el.props.ariaLabel === MASTERNODE_COLLATERAL_PREP_COPY.coinModeAriaLabel)!
    ;(modeControl().props.onChange as (mode: string) => void)('manual')
    expect(controlledMode).toBe('manual')
    expect(controlledManualKeys).toEqual([`${coinA.txid}:0`, `${coinB.txid}:0`])

    tree = renderSection()
    let rows = collectElements(tree).filter(el => el.type === 'mock-check-row')
    const rowA = rows.find(el => String(el.props.label).includes(coinA.txid))!
    const rowC = rows.find(el => String(el.props.label).includes(coinC.txid))!
    ;(rowA.props.onChange as (checked: boolean) => void)(false)
    ;(rowC.props.onChange as (checked: boolean) => void)(true)
    expect(controlledManualKeys).toEqual([`${coinB.txid}:0`, `${coinC.txid}:0`])

    tree = renderSection()
    ;(modeControl().props.onChange as (mode: string) => void)('auto')
    expect(controlledMode).toBe('auto')
    expect(controlledManualKeys).toEqual([`${coinB.txid}:0`, `${coinC.txid}:0`])

    tree = renderSection()
    ;(modeControl().props.onChange as (mode: string) => void)('manual')
    expect(controlledMode).toBe('manual')
    expect(controlledManualKeys).toEqual([`${coinB.txid}:0`, `${coinC.txid}:0`])

    tree = renderSection()
    rows = collectElements(tree).filter(el => el.type === 'mock-check-row')
    expect(rows.find(el => String(el.props.label).includes(coinA.txid))!.props.checked).toBe(false)
    expect(rows.find(el => String(el.props.label).includes(coinB.txid))!.props.checked).toBe(true)
    expect(rows.find(el => String(el.props.label).includes(coinC.txid))!.props.checked).toBe(true)

    const clearBtn = collectElements(tree).find(
      el => el.type === 'button' && el.props.children === MASTERNODE_COLLATERAL_PREP_COPY.clearSelectionButton,
    )!
    ;(clearBtn.props.onClick as () => void)()
    expect(controlledManualKeys).toEqual([])

    tree = renderSection()
    ;(modeControl().props.onChange as (mode: string) => void)('auto')
    tree = renderSection()
    ;(modeControl().props.onChange as (mode: string) => void)('manual')
    expect(controlledManualKeys).toEqual([])
    tree = renderSection()
    rows = collectElements(tree).filter(el => el.type === 'mock-check-row')
    expect(rows.every(el => el.props.checked === false)).toBe(true)

    const selectAllBtn = collectElements(tree).find(
      el => el.type === 'button' && el.props.children === MASTERNODE_COLLATERAL_PREP_COPY.selectAllButton,
    )!
    ;(selectAllBtn.props.onClick as () => void)()
    expect(controlledManualKeys).toEqual([`${coinA.txid}:0`, `${coinB.txid}:0`, `${coinC.txid}:0`])
    tree = renderSection()
    rows = collectElements(tree).filter(el => el.type === 'mock-check-row')
    expect(rows.every(el => el.props.checked === true)).toBe(true)
  })

  it('auto-fills wallet-derived Platform Node ID for Evonodes without clobbering manual edits', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 80), satoshis: 400_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 81), satoshis: 400_000_000_000n })
    const derivedNodeA = 'aa'.repeat(20)
    const derivedNodeB = 'bb'.repeat(20)
    const manualNodeId = 'cc'.repeat(20)

    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: { collateral: { txid: string } }) =>
      Promise.resolve(
        makePreview({
          type: 'Evo',
          collateral: { txid: dto.collateral.txid, vout: 0 },
          platformNodeId: dto.collateral.txid === coinA.txid ? derivedNodeA : derivedNodeB,
          platformP2PPort: 36656,
          platformHttpPort: 1443,
        }),
      ),
    )

    const initialDraft = createInitialRegisterDraft('testnet')
    const wizardState = {
      ...createInitialRegisterWizardState('testnet', true),
      step: 1,
      draft: {
        ...initialDraft,
        type: 'Evo' as const,
        collateralSource: 'prepare' as const,
        selectedCollateral: `${coinA.txid}:0`,
      },
    }

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: vi.fn().mockResolvedValue(undefined),
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        previewMasternodeRegistration,
        getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
        signAndBroadcastMasternodeRegistration: vi.fn(),
      },
    }))
    vi.doMock('@renderer/contexts/AuthContext', () => ({
      useAuth: () => ({ status: { network: 'testnet', walletDataRevision: 1 } }),
    }))
    vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
      useWalletUtxos: () => ({ utxos: [coinA, coinB], loading: false, error: null, retry: vi.fn() }),
    }))
    vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
      useWalletAddressOptions: () => ({
        options: [],
        receiving: [],
        change: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        defaultPayoutAddress: makeDashAddress(140, 82),
        badgeFor: () => undefined,
        loading: false,
        err: null,
        retry: () => {},
      }),
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
      getOrCreateRegisterWizardState: () => wizardState,
      saveRegisterWizardState: () => {},
      clearRegisterWizardDraft: () => {},
    }))
    vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
    vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection', () => ({
      default: 'mock-prepare-collateral-section',
    }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
      RegisterStepAddresses: 'mock-step-addresses',
      RegisterStepCollateral: 'mock-step-collateral',
      RegisterStepNetwork: 'mock-step-network',
      RegisterStepNodeType: 'mock-step-node-type',
      RegisterStepReview: 'mock-step-review',
      RegisterWizardDone: 'mock-wizard-done',
    }))

    const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')
    const renderWizard = () => {
      harness.resetRender()
      return MockedRegisterMasternodeWizard({
        walletId: 'wallet-1',
        onBack: () => {},
        onOpenNode: () => {},
      })
    }

    let tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    tree = renderWizard()

    let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    let stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect(previewMasternodeRegistration).toHaveBeenCalledWith('wallet-1', expect.objectContaining({ platformNodeId: null }))
    expect((stepsProp[3].content.props.draft as RegisterWizardDraft).platformNodeId).toBe(derivedNodeA)

    ;(stepsProp[3].content.props.onPlatformNodeIdChange as (value: string) => void)(manualNodeId)
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect((stepsProp[3].content.props.draft as RegisterWizardDraft).platformNodeId).toBe(manualNodeId)

    const prepEl = stepsProp[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>
    ;(prepEl.props.onSelectExactOutpoint as (outpoint: string) => void)(`${coinB.txid}:0`)
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()
    tree = renderWizard()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    tree = renderWizard()

    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect((stepsProp[3].content.props.draft as RegisterWizardDraft).platformNodeId).toBe(manualNodeId)

    ;(stepsProp[3].content.props.onUseWalletPlatformNodeId as () => void)()
    tree = renderWizard()
    wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
    stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
    expect((stepsProp[3].content.props.draft as RegisterWizardDraft).platformNodeId).toBe(derivedNodeB)
  })

  it('disables Step 4 broadcast when height > 0 with confirmations: 0 or missing manual coin until confirmations: 1 arrives', async () => {
    vi.useFakeTimers()
    try {
      const harness = createHookHarness()
      setupMockedReact(harness)

      const manualTxid = 'a'.repeat(64)
      const manualCoinZeroConf = makeCoin({
        txid: manualTxid,
        vout: 0,
        address: makeDashAddress(140, 90),
        height: 150,
        confirmations: 0,
      })
      let currentUtxos: SelectableUtxo[] = []
      const preview = makePreview({ collateral: { txid: manualTxid, vout: 0 } })
      const previewMasternodeRegistration = vi.fn().mockResolvedValue(preview)
      const signAndBroadcastMasternodeRegistration = vi.fn()
      const retryUtxos = vi.fn()

      const initialDraft = createInitialRegisterDraft('testnet')
      const wizardState = {
        ...createInitialRegisterWizardState('testnet', true),
        step: 4,
        draft: {
          ...initialDraft,
          collateralSource: 'manual' as const,
          manualTxid: manualTxid.toUpperCase(),
          manualVout: '0',
          payoutMode: 'wallet' as const,
        },
      }

      vi.doMock('@renderer/api', () => ({
        API: {
          setUtxoLocked: vi.fn().mockResolvedValue(undefined),
          verifyWalletPassword: vi.fn().mockResolvedValue(true),
          previewMasternodeRegistration,
          getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
          signAndBroadcastMasternodeRegistration,
        },
      }))
      vi.doMock('@renderer/contexts/AuthContext', () => ({
        useAuth: () => ({ status: { network: 'testnet', walletDataRevision: 1 } }),
      }))
      vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
        useWalletUtxos: () => ({ utxos: currentUtxos, loading: false, error: null, retry: retryUtxos }),
      }))
      vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
        useWalletAddressOptions: () => ({
          options: [],
          receiving: [],
          change: [],
          requests: [],
          claimedAddresses: new Set<string>(),
          labelsByAddress: new Map<string, string>(),
          defaultPayoutAddress: makeDashAddress(140, 91),
          badgeFor: () => undefined,
          loading: false,
          err: null,
          retry: () => {},
        }),
      }))
      vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
      vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
      vi.doMock('@renderer/utils/masternodeRegistrationDraft', async importOriginal => ({
        ...(await importOriginal<typeof import('@renderer/utils/masternodeRegistrationDraft')>()),
        getOrCreateRegisterWizardState: () => wizardState,
        saveRegisterWizardState: () => {},
        clearRegisterWizardDraft: () => {},
      }))
      vi.doMock('@renderer/utils/pendingMasternodes', () => ({ recordPendingMasternode: () => {} }))
      vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
      vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
        RegisterStepAddresses: 'mock-step-addresses',
        RegisterStepCollateral: 'mock-step-collateral',
        RegisterStepNetwork: 'mock-step-network',
        RegisterStepNodeType: 'mock-step-node-type',
        RegisterStepReview: 'mock-step-review',
        RegisterWizardDone: 'mock-wizard-done',
      }))

      const { default: MockedRegisterMasternodeWizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')
      const renderWizard = () => {
        harness.resetRender()
        return MockedRegisterMasternodeWizard({
          walletId: 'wallet-1',
          onBack: () => {},
          onOpenNode: () => {},
        })
      }

      let tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()

      let wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      let stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(retryUtxos).toHaveBeenCalledTimes(1)
      expect(wizardEl.props.submitLabel).toBe(REGISTER_WIZARD_COPY.submitAwaitingConfirmation)
      expect(wizardEl.props.submitDisabled).toBe(true)
      expect(stepsProp[4].content.props.preview).not.toBeNull()

      currentUtxos = [manualCoinZeroConf]
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      tree = renderWizard()

      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(wizardEl.props.submitLabel).toBe(REGISTER_WIZARD_COPY.submitAwaitingConfirmation)
      expect(wizardEl.props.submitDisabled).toBe(true)
      ;(stepsProp[4].content.props.onPasswordChange as (value: string) => void)('secret')
      tree = renderWizard()
      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      expect(wizardEl.props.submitDisabled).toBe(true)
      await (wizardEl.props.onSubmit as () => Promise<void> | void)()
      expect(signAndBroadcastMasternodeRegistration).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(COLLATERAL_CONFIRMATION_POLL_MS)
      expect(retryUtxos).toHaveBeenCalledTimes(2)

      currentUtxos = [{ ...manualCoinZeroConf, confirmations: 1 }]
      tree = renderWizard()
      for (const effect of harness.pendingEffects.splice(0)) effect()
      await flushPromises()
      tree = renderWizard()

      wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      stepsProp = wizardEl.props.steps as Array<{ content: React.ReactElement<Record<string, unknown>> }>
      expect(wizardEl.props.submitLabel).toBe(REGISTER_WIZARD_COPY.submit)
      expect(wizardEl.props.submitDisabled).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  function mockWizardModules(options: {
    utxos: SelectableUtxo[] | (() => SelectableUtxo[])
    previewMasternodeRegistration: ReturnType<typeof vi.fn>
    setUtxoLocked: ReturnType<typeof vi.fn>
    walletDataRevision?: () => number
    addWalletAddress?: ReturnType<typeof vi.fn>
    sendTransaction?: ReturnType<typeof vi.fn>
    getUtxos?: ReturnType<typeof vi.fn>
    signAndBroadcastMasternodeRegistration?: ReturnType<typeof vi.fn>
    recordPendingMasternode?: ReturnType<typeof vi.fn>
  }): void {
    const resolveUtxos = () => (typeof options.utxos === 'function' ? options.utxos() : options.utxos)
    vi.doUnmock('@renderer/utils/masternodeRegistrationDraft')
    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: options.setUtxoLocked,
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        previewMasternodeRegistration: options.previewMasternodeRegistration,
        getPreferences: vi.fn().mockResolvedValue({ general: { coreFeeMultiplier: 1 } }),
        signAndBroadcastMasternodeRegistration: options.signAndBroadcastMasternodeRegistration ?? vi.fn(),
        addWalletAddress: options.addWalletAddress ?? vi.fn().mockResolvedValue(makeDashAddress(140, 199)),
        sendTransaction: options.sendTransaction ?? vi.fn(),
        getUtxos: options.getUtxos ?? vi.fn().mockImplementation(async () => resolveUtxos()),
      },
    }))
    vi.doMock('@renderer/contexts/AuthContext', () => ({
      useAuth: () => ({ status: { network: 'testnet', walletDataRevision: options.walletDataRevision?.() ?? 1 } }),
    }))
    vi.doMock('@renderer/hooks/useWalletUtxos', () => ({
      useWalletUtxos: () => ({ utxos: resolveUtxos(), loading: false, error: null, retry: () => {} }),
    }))
    vi.doMock('@renderer/hooks/useWalletAddressOptions', () => ({
      useWalletAddressOptions: () => ({
        options: [],
        receiving: [],
        change: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        defaultPayoutAddress: makeDashAddress(140, 120),
        badgeFor: () => undefined,
        loading: false,
        err: null,
        retry: () => {},
      }),
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useMasternodes', () => ({ refreshMasternodes: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useReceiveRequests', () => ({
      addReceiveRequest: vi.fn().mockResolvedValue(undefined),
      deleteReceiveRequest: vi.fn().mockResolvedValue(undefined),
    }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/utils/pendingMasternodes', () => ({
      recordPendingMasternode: options.recordPendingMasternode ?? (() => {}),
    }))
    vi.doMock('@renderer/components/pages/transfer/TransferWizard', () => ({ default: 'mock-transfer-wizard' }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection', () => ({
      default: 'mock-prepare-collateral-section',
    }))
    vi.doMock('@renderer/components/pages/masternodes/nodes/RegisterWizardSteps', () => ({
      RegisterStepAddresses: 'mock-step-addresses',
      RegisterStepCollateral: 'mock-step-collateral',
      RegisterStepNetwork: 'mock-step-network',
      RegisterStepNodeType: 'mock-step-node-type',
      RegisterStepReview: 'mock-step-review',
      RegisterWizardDone: 'mock-wizard-done',
    }))
  }

  type WizardStepEntry = { canAdvance?: boolean; content: React.ReactElement<Record<string, unknown>> }

  async function loadWizardHarness(walletId: string, harness: ReturnType<typeof createHookHarness>) {
    const draftStore = await import('@renderer/utils/masternodeRegistrationDraft')
    const { default: Wizard } = await import('@renderer/components/pages/masternodes/nodes/RegisterMasternodeWizard')
    const render = () => {
      harness.resetRender()
      return Wizard({ walletId, onBack: () => {}, onOpenNode: () => {} })
    }
    const settleTree = async () => {
      let tree = render()
      for (let i = 0; i < 3; i++) {
        for (const effect of harness.pendingEffects.splice(0)) effect()
        await flushPromises()
        await flushPromises()
        tree = render()
      }
      return tree
    }
    const settle = async () => {
      const tree = await settleTree()
      const wizardEl = collectElements(tree).find(el => el.type === 'mock-transfer-wizard')!
      return { wizardEl, steps: wizardEl.props.steps as WizardStepEntry[] }
    }
    const remount = async () => {
      harness.resetAll()
      return settle()
    }
    return { draftStore, settle, settleTree, remount }
  }

  it('persists Platform Node ID wallet/external mode across remounts and falls back when no unused platform node key remains', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-node-id-mode'
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 100), satoshis: 400_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 101), satoshis: 400_000_000_000n })
    const derivedNodeId = 'ab'.repeat(20)
    const externalNodeId = 'cd'.repeat(20)
    const keyError = 'No unused platform node key in this wallet: re-enter the wallet password to derive more'
    let walletKeysExhausted = false
    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) => {
      if (dto.platformNodeId == null && walletKeysExhausted) return Promise.reject(new Error(keyError))
      return Promise.resolve(makePreview({
        type: 'Evo',
        collateral: dto.collateral!,
        ownerAddress: makeDashAddress(140, 102),
        platformNodeId: dto.platformNodeId ?? derivedNodeId,
        platformP2PPort: 36656,
        platformHttpPort: 1443,
      }))
    })
    mockWizardModules({ utxos: [coinA, coinB], previewMasternodeRegistration, setUtxoLocked: vi.fn().mockResolvedValue(undefined) })

    const { draftStore, settle, remount } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 3,
      draft: { ...seeded.draft, type: 'Evo', collateralSource: 'prepare', selectedCollateral: `${coinA.txid}:0` },
    })
    const networkProps = (steps: WizardStepEntry[]) => steps[3].content.props
    const networkDraft = (steps: WizardStepEntry[]) => networkProps(steps).draft as RegisterWizardDraft

    let { steps } = await settle()
    expect(networkProps(steps).platformNodeIdMode).toBe('wallet')
    expect(networkProps(steps).derivedPlatformNodeId).toBe(derivedNodeId)
    expect(networkProps(steps).platformNodeIdError).toBeNull()
    expect(networkDraft(steps).platformNodeId).toBe(derivedNodeId)

    ;(networkProps(steps).onPlatformNodeIdChange as (value: string) => void)(externalNodeId)
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdMode).toBe('external')
    expect(networkDraft(steps).platformNodeId).toBe(externalNodeId)

    ;({ steps } = await remount())
    expect(networkProps(steps).platformNodeIdMode).toBe('external')
    expect(networkProps(steps).derivedPlatformNodeId).toBe(derivedNodeId)
    expect(networkDraft(steps).platformNodeId).toBe(externalNodeId)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').platformNodeIdMode).toBe('external')
    expect(previewMasternodeRegistration.mock.calls.every(([, dto]) => (dto as MasternodeRegistrationDto).platformNodeId === null)).toBe(true)

    ;(networkProps(steps).onUseWalletPlatformNodeId as () => void)()
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdMode).toBe('wallet')
    expect(networkDraft(steps).platformNodeId).toBe(derivedNodeId)

    ;({ steps } = await remount())
    expect(networkProps(steps).platformNodeIdMode).toBe('wallet')
    expect(networkDraft(steps).platformNodeId).toBe(derivedNodeId)

    walletKeysExhausted = true
    const prepEl = steps[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>
    ;(prepEl.props.onSelectExactOutpoint as (outpoint: string) => void)(`${coinB.txid}:0`)
    ;({ steps } = await settle())

    expect(previewMasternodeRegistration).toHaveBeenCalledWith(walletId, expect.objectContaining({
      collateral: { txid: coinB.txid, vout: 0 },
      platformNodeId: KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
    }))
    expect(networkProps(steps).platformNodeIdError).toBe(keyError)
    expect(networkProps(steps).derivedPlatformNodeId).toBeNull()
    expect(networkDraft(steps).platformNodeId).toBe('')
    const keyPreview = steps[2].content.props.keyPreview as MasternodeRegistrationPreviewDto
    expect(keyPreview.ownerAddress).toBe(makeDashAddress(140, 102))
    expect(keyPreview.collateral.txid).toBe(coinB.txid)
    expect(keyPreview.platformNodeId).toBeNull()
    expect(steps[2].content.props.keyPreviewError).toBeNull()
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').draft.platformNodeId).toBe('')

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('restores collateral prep state after remount and clears it with the auto-lock on a tier switch', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-tier-switch'
    const preparedCoin = makeCoin({
      txid: '3'.repeat(64),
      vout: 1,
      address: makeDashAddress(140, 110),
      satoshis: 100_000_000_000n,
      height: 0,
      confirmations: 0,
    })
    const preparedKey = `${preparedCoin.txid}:1`
    const evoCoin = makeCoin({ txid: '4'.repeat(64), vout: 0, address: makeDashAddress(140, 111), satoshis: 400_000_000_000n })
    const spareCoin = makeCoin({ txid: '5'.repeat(64), vout: 0, address: makeDashAddress(140, 112), satoshis: 50_000_000_000n })
    const spareKey = `${spareCoin.txid}:0`
    const setUtxoLocked = vi.fn().mockResolvedValue(undefined)
    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({ type: dto.type, collateral: dto.collateral!, platformNodeId: dto.type === 'Evo' ? 'ef'.repeat(20) : null })),
    )
    mockWizardModules({ utxos: [evoCoin, spareCoin], previewMasternodeRegistration, setUtxoLocked })

    const { draftStore, settle, remount } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 1,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: preparedKey },
      prepCoinMode: 'manual',
      prepManualKeys: [spareKey],
      preparedOutpoint: preparedKey,
      preparedCoin,
    })
    const prepProps = (steps: WizardStepEntry[]) =>
      (steps[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>).props

    let { wizardEl, steps } = await settle()
    expect(prepProps(steps)).toMatchObject({
      coinMode: 'manual',
      manualKeys: [spareKey],
      preparedOutpoint: preparedKey,
      activeExactOutpoint: preparedKey,
    })

    ;({ wizardEl, steps } = await remount())
    expect(prepProps(steps)).toMatchObject({
      coinMode: 'manual',
      manualKeys: [spareKey],
      preparedOutpoint: preparedKey,
      activeExactOutpoint: preparedKey,
    })

    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(2)
    await flushPromises()
    expect(setUtxoLocked).toHaveBeenCalledWith(walletId, preparedCoin.txid, 1, true)
    ;({ wizardEl, steps } = await settle())
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(0)
    ;({ wizardEl, steps } = await settle())
    setUtxoLocked.mockClear()

    ;(steps[0].content.props.updateDraft as (patch: Partial<RegisterWizardDraft>) => void)({ type: 'Evo' })
    await flushPromises()
    ;({ wizardEl, steps } = await settle())

    expect(setUtxoLocked).toHaveBeenCalledWith(walletId, preparedCoin.txid, 1, false)
    expect(prepProps(steps)).toMatchObject({
      type: 'Evo',
      coinMode: 'auto',
      manualKeys: null,
      preparedOutpoint: null,
      activeExactOutpoint: `${evoCoin.txid}:0`,
    })
    expect((steps[0].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe('')
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet')).toMatchObject({
      prepCoinMode: 'auto',
      prepManualKeys: null,
      preparedOutpoint: null,
      preparedCoin: null,
    })

    ;(prepProps(steps).onCoinModeChange as (mode: string) => void)('manual')
    ;({ steps } = await settle())
    ;(steps[0].content.props.updateDraft as (patch: Partial<RegisterWizardDraft>) => void)({ type: 'Evo' })
    ;({ steps } = await settle())
    expect(prepProps(steps).coinMode).toBe('manual')

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('preserves pending preparedCoin selection while lagging, and resets stale explicit or spent preparedOutpoint to auto-select remaining exact coin', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-stale-collateral'
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 121), satoshis: 100_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 122), satoshis: 100_000_000_000n })
    const pendingPreparedCoin = makeCoin({
      txid: '3'.repeat(64),
      vout: 1,
      address: makeDashAddress(140, 123),
      satoshis: 100_000_000_000n,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    const preparedMissing = `${pendingPreparedCoin.txid}:1`
    let currentUtxos = [coinA, coinB]

    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({ type: dto.type, collateral: dto.collateral! })),
    )
    mockWizardModules({
      utxos: () => currentUtxos,
      previewMasternodeRegistration,
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
    })

    const { draftStore, settle } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 1,
      preparedOutpoint: preparedMissing,
      preparedCoin: pendingPreparedCoin,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: preparedMissing },
    })

    let { steps } = await settle()
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe(preparedMissing)

    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 1,
      preparedOutpoint: null,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: `${coinA.txid}:0` },
    })
    const { remount } = await loadWizardHarness(walletId, harness)
    ;({ steps } = await remount())
    expect(steps[1].content.props.activeCollateral).toBe(`${coinA.txid}:0`)

    currentUtxos = [coinB]
    ;({ steps } = await settle())
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe('')
    expect(steps[1].content.props.activeCollateral).toBe(`${coinB.txid}:0`)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').draft.selectedCollateral).toBe('')

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('refreshes Step 4 preview on walletDataRevision smoothly without blanking existing preview and recovers from errors', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-step4-revision-refresh'
    const coin = makeCoin({ txid: '7'.repeat(64), vout: 0, address: makeDashAddress(140, 140), satoshis: 100_000_000_000n })
    const preview1 = makePreview({ collateral: { txid: coin.txid, vout: 0 }, unsignedHex: '01000001', feeDuffs: 1000n })
    const preview2 = makePreview({ collateral: { txid: coin.txid, vout: 0 }, unsignedHex: '01000002', feeDuffs: 1200n })
    const preview3 = makePreview({ collateral: { txid: coin.txid, vout: 0 }, unsignedHex: '01000003', feeDuffs: 1000n })
    let walletDataRevision = 1
    let callCount = 0
    let resolveDeferred: ((value: MasternodeRegistrationPreviewDto) => void) | null = null

    const previewMasternodeRegistration = vi.fn().mockImplementation(() => {
      callCount += 1
      if (callCount === 1) return Promise.resolve(preview1)
      if (callCount === 2) {
        return new Promise<MasternodeRegistrationPreviewDto>(resolve => {
          resolveDeferred = resolve
        })
      }
      if (callCount === 3) return Promise.reject(new Error('No spendable funds in this wallet'))
      return Promise.resolve(preview3)
    })

    mockWizardModules({
      utxos: [coin],
      previewMasternodeRegistration,
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
      walletDataRevision: () => walletDataRevision,
    })

    const { draftStore, settle } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 4,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: `${coin.txid}:0` },
    })

    let { steps } = await settle()
    expect(previewMasternodeRegistration).toHaveBeenCalledTimes(1)
    expect(steps[4].content.props.preview).toEqual(preview1)
    expect(steps[4].content.props.previewLoading).toBe(false)
    expect(steps[4].content.props.previewRefreshing).toBe(false)

    walletDataRevision = 2
    ;({ steps } = await settle())
    expect(previewMasternodeRegistration).toHaveBeenCalledTimes(2)
    expect(steps[4].content.props.preview).toEqual(preview1)
    expect(steps[4].content.props.previewLoading).toBe(false)
    expect(steps[4].content.props.previewRefreshing).toBe(true)

    resolveDeferred!(preview2)
    await flushPromises()
    ;({ steps } = await settle())
    expect(steps[4].content.props.preview).toEqual(preview2)
    expect(steps[4].content.props.previewRefreshing).toBe(false)
    expect(steps[4].content.props.previewError).toBeNull()

    walletDataRevision = 3
    ;({ steps } = await settle())
    expect(previewMasternodeRegistration).toHaveBeenCalledTimes(3)
    expect(steps[4].content.props.previewError).toBe('No spendable funds in this wallet')

    walletDataRevision = 4
    ;({ steps } = await settle())
    expect(previewMasternodeRegistration).toHaveBeenCalledTimes(4)
    expect(steps[4].content.props.previewError).toBeNull()
    expect(steps[4].content.props.preview).toEqual(preview3)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('returns to Step 1 and clears stale collateral or spent preparedOutpoint in prepare mode while leaving manual mode untouched', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-stale-step-reset'
    const coinA = makeCoin({ txid: '8'.repeat(64), vout: 0, address: makeDashAddress(140, 145), satoshis: 100_000_000_000n })
    const coinB = makeCoin({ txid: '9'.repeat(64), vout: 0, address: makeDashAddress(140, 146), satoshis: 100_000_000_000n })
    const nonExactCoin = makeCoin({ txid: 'a'.repeat(64), vout: 0, address: makeDashAddress(140, 147), satoshis: 99_999_999_610n })
    let currentUtxos: SelectableUtxo[] = [coinB]

    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({ type: dto.type, collateral: dto.collateral! })),
    )
    mockWizardModules({
      utxos: () => currentUtxos,
      previewMasternodeRegistration,
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
    })

    const { draftStore, remount } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)

    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 2,
      preparedOutpoint: `${coinA.txid}:0`,
      preparedCoin: null,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: `${coinA.txid}:0` },
    })
    let { wizardEl, steps } = await remount()
    expect(wizardEl.props.currentStep).toBe(1)
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe('')
    expect(steps[1].content.props.activeCollateral).toBe(`${coinB.txid}:0`)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet')).toMatchObject({
      step: 1,
      preparedOutpoint: null,
      draft: expect.objectContaining({ selectedCollateral: '' }),
    })

    currentUtxos = [nonExactCoin]
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 4,
      preparedOutpoint: null,
      preparedCoin: null,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: `${coinA.txid}:0` },
    })
    ;({ wizardEl, steps } = await remount())
    expect(wizardEl.props.currentStep).toBe(1)
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe('')
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').step).toBe(1)

    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 4,
      preparedOutpoint: null,
      preparedCoin: null,
      draft: { ...seeded.draft, collateralSource: 'auto', selectedCollateral: '' },
    })
    ;({ wizardEl } = await remount())
    expect(wizardEl.props.currentStep).toBe(1)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').step).toBe(1)

    currentUtxos = []
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 4,
      draft: {
        ...seeded.draft,
        collateralSource: 'manual',
        manualTxid: coinA.txid,
        manualVout: '0',
      },
    })
    ;({ wizardEl } = await remount())
    expect(wizardEl.props.currentStep).toBe(4)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet').step).toBe(4)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('blocks Step 3 Continue when wallet Platform Node ID fails and unblocks on custom ID, Use wallet ID retry, or walletDataRevision change', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-node-id-retry'
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 130), satoshis: 400_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 131), satoshis: 400_000_000_000n })
    const derivedNodeId = 'ab'.repeat(20)
    const externalNodeId = 'cd'.repeat(20)
    const keyError = 'No unused platform node key in this wallet: re-enter the wallet password to derive more'
    let walletKeysExhausted = true
    let walletDataRevision = 1

    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) => {
      if (dto.platformNodeId == null && walletKeysExhausted) return Promise.reject(new Error(keyError))
      return Promise.resolve(makePreview({
        type: 'Evo',
        collateral: dto.collateral!,
        ownerAddress: makeDashAddress(140, 132),
        platformNodeId: dto.platformNodeId ?? derivedNodeId,
        platformP2PPort: 36656,
        platformHttpPort: 1443,
      }))
    })
    mockWizardModules({
      utxos: [coinA, coinB],
      previewMasternodeRegistration,
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
      walletDataRevision: () => walletDataRevision,
    })

    const { draftStore, settle } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 3,
      platformNodeIdMode: 'wallet',
      draft: { ...seeded.draft, type: 'Evo', collateralSource: 'prepare', selectedCollateral: `${coinA.txid}:0` },
    })
    const networkProps = (steps: WizardStepEntry[]) => steps[3].content.props
    const networkDraft = (steps: WizardStepEntry[]) => networkProps(steps).draft as RegisterWizardDraft

    let { steps } = await settle()
    expect(networkProps(steps).platformNodeIdMode).toBe('wallet')
    expect(networkProps(steps).platformNodeIdError).toBe(keyError)
    expect(networkProps(steps).derivedPlatformNodeId).toBeNull()
    expect(steps[3].canAdvance).toBe(false)

    ;(networkProps(steps).onPlatformNodeIdChange as (value: string) => void)(externalNodeId)
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdMode).toBe('external')
    expect(networkDraft(steps).platformNodeId).toBe(externalNodeId)
    expect(steps[3].canAdvance).toBe(true)

    walletKeysExhausted = false
    ;(networkProps(steps).onUseWalletPlatformNodeId as () => void)()
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdMode).toBe('wallet')
    expect(networkProps(steps).platformNodeIdError).toBeNull()
    expect(networkProps(steps).derivedPlatformNodeId).toBe(derivedNodeId)
    expect(networkDraft(steps).platformNodeId).toBe(derivedNodeId)
    expect(steps[3].canAdvance).toBe(true)

    walletKeysExhausted = true
    const prepEl = steps[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>
    ;(prepEl.props.onSelectExactOutpoint as (outpoint: string) => void)(`${coinB.txid}:0`)
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdError).toBe(keyError)
    expect(networkProps(steps).derivedPlatformNodeId).toBeNull()
    expect(networkDraft(steps).platformNodeId).toBe('')
    expect(steps[3].canAdvance).toBe(false)

    walletKeysExhausted = false
    walletDataRevision = 2
    ;({ steps } = await settle())
    expect(networkProps(steps).platformNodeIdError).toBeNull()
    expect(networkProps(steps).derivedPlatformNodeId).toBe(derivedNodeId)
    expect(networkDraft(steps).platformNodeId).toBe(derivedNodeId)
    expect(steps[3].canAdvance).toBe(true)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('switches cleanly between Auto-select exact collateral, Manual combine, and back to Auto-select', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-prep-auto-manual-roundtrip'
    const exactCoin = makeCoin({
      txid: '1'.repeat(64),
      vout: 0,
      address: makeDashAddress(140, 140),
      satoshis: 100_000_000_000n,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    const bigCoin = makeCoin({
      txid: '2'.repeat(64),
      vout: 0,
      address: makeDashAddress(140, 141),
      satoshis: 122_200_000_000n,
    })
    const smallCoin = makeCoin({
      txid: '3'.repeat(64),
      vout: 0,
      address: makeDashAddress(140, 142),
      satoshis: 100_000_000n,
    })

    mockWizardModules({
      utxos: [exactCoin, bigCoin, smallCoin],
      previewMasternodeRegistration: vi.fn().mockRejectedValue(new Error('not ready')),
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
    })

    const { draftStore, settle } = await loadWizardHarness(walletId, harness)
    const prepEl = (steps: WizardStepEntry[]) => steps[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>

    let { steps } = await settle()
    expect(prepEl(steps).props.activeExactOutpoint).toBe(`${exactCoin.txid}:0`)
    expect(prepEl(steps).props.coinMode).toBe('auto')

    // Switch to Manual, enter combine mode, then switch back to Auto-select
    ;(prepEl(steps).props.onCoinModeChange as (mode: 'auto' | 'manual') => void)('manual')
    ;({ steps } = await settle())
    expect(prepEl(steps).props.coinMode).toBe('manual')
    expect(prepEl(steps).props.activeExactOutpoint).toBe(`${exactCoin.txid}:0`)

    ;(prepEl(steps).props.onStartCombineMode as () => void)()
    ;({ steps } = await settle())
    expect(prepEl(steps).props.activeExactOutpoint).toBeNull()

    ;(prepEl(steps).props.onCoinModeChange as (mode: 'auto' | 'manual') => void)('auto')
    ;(prepEl(steps).props.onAutoSelectCollateral as () => void)()
    ;({ steps } = await settle())
    expect(prepEl(steps).props.coinMode).toBe('auto')
    expect(prepEl(steps).props.activeExactOutpoint).toBe(`${exactCoin.txid}:0`)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('allows unchecking an unlocked exact coin after Select all in Manual combine mode', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const exactCoin = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 150), satoshis: 100_000_000_000n, isLocked: false })
    const spendableCoin = makeCoin({ txid: '2'.repeat(64), vout: 0, address: makeDashAddress(140, 151), satoshis: 50_000_000_000n, isLocked: false })
    const exactKey = `${exactCoin.txid}:0`
    const spendableKey = `${spendableCoin.txid}:0`

    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: vi.fn().mockResolvedValue(undefined),
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        estimateFee: vi.fn().mockResolvedValue({ feeDuffs: 500n }),
        sendTransaction: vi.fn(),
        getUtxos: vi.fn().mockResolvedValue([]),
        addWalletAddress: vi.fn().mockResolvedValue(makeDashAddress(140, 152)),
      },
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useReceiveRequests', () => ({
      addReceiveRequest: vi.fn().mockResolvedValue(undefined),
      deleteReceiveRequest: vi.fn().mockResolvedValue(undefined),
    }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/components/ui/CheckRow', () => ({ default: 'mock-check-row' }))
    vi.doMock('@renderer/components/ui/PasswordField', () => ({ default: 'mock-password-field' }))
    vi.doMock('@renderer/components/dash-ui-kit-extended', async importOriginal => ({
      ...(await importOriginal<typeof import('@renderer/components/dash-ui-kit-extended')>()),
      Button: 'mock-button',
    }))

    const { default: MockedPrepareCollateralSection } = await import('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection')

    let manualKeys: string[] | null = []
    const onStartCombineMode = vi.fn()
    const renderSection = () => {
      harness.resetRender()
      return MockedPrepareCollateralSection({
        walletId: 'wallet-select-all-exact',
        type: 'Regular',
        network: 'testnet',
        utxos: [exactCoin, spendableCoin],
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint: null,
        preparedOutpoint: null,
        coinMode: 'manual',
        onCoinModeChange: () => {},
        manualKeys,
        onManualKeysChange: updater => {
          manualKeys = typeof updater === 'function' ? updater(manualKeys) : updater
        },
        utxosLoading: false,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode,
        onPrepared: () => {},
      })
    }

    let tree = renderSection()
    const selectAllBtn = collectElements(tree).find(
      el => el.type === 'button' && el.props.children === MASTERNODE_COLLATERAL_PREP_COPY.selectAllButton,
    )!
    ;(selectAllBtn.props.onClick as () => void)()
    expect(manualKeys).toEqual([exactKey, spendableKey])

    tree = renderSection()
    const exactRow = collectElements(tree).find(
      el => el.type === 'mock-check-row' && String(el.props.label).includes(exactCoin.txid),
    )!
    expect(exactRow.props.checked).toBe(true)

    ;(exactRow.props.onChange as (checked: boolean) => void)(false)
    expect(manualKeys).toEqual([spendableKey])
    expect(onStartCombineMode).not.toHaveBeenCalled()
  })

  it('defers receiving address derivation and combine form while initial UTXOs are loading', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const addWalletAddress = vi.fn().mockResolvedValue(makeDashAddress(140, 155))
    vi.doMock('@renderer/api', () => ({
      API: {
        setUtxoLocked: vi.fn().mockResolvedValue(undefined),
        verifyWalletPassword: vi.fn().mockResolvedValue(true),
        estimateFee: vi.fn().mockResolvedValue({ feeDuffs: 500n }),
        sendTransaction: vi.fn(),
        getUtxos: vi.fn().mockResolvedValue([]),
        addWalletAddress,
      },
    }))
    vi.doMock('@renderer/hooks/useAdresses', () => ({ refreshAddresses: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/hooks/useAsyncWithCache', () => ({ invalidateAsyncCache: vi.fn() }))
    vi.doMock('@renderer/hooks/useReceiveRequests', () => ({
      addReceiveRequest: vi.fn().mockResolvedValue(undefined),
      deleteReceiveRequest: vi.fn().mockResolvedValue(undefined),
    }))
    vi.doMock('@renderer/hooks/useWalletBalance', () => ({ refreshBalance: vi.fn().mockResolvedValue(undefined) }))
    vi.doMock('@renderer/components/ui/PasswordField', () => ({ default: 'mock-password-field' }))
    vi.doMock('@renderer/components/ui/Skeleton', () => ({ default: 'mock-list-skeleton' }))

    const { default: MockedPrepareCollateralSection } = await import('@renderer/components/pages/masternodes/nodes/PrepareCollateralSection')

    let utxosLoading = true
    let utxos: SelectableUtxo[] = []
    let activeExactOutpoint: string | null = null
    const renderSection = () => {
      harness.resetRender()
      return MockedPrepareCollateralSection({
        walletId: 'wallet-utxos-loading-guard',
        type: 'Regular',
        network: 'testnet',
        utxos,
        receiving: [],
        requests: [],
        claimedAddresses: new Set<string>(),
        labelsByAddress: new Map<string, string>(),
        badgeFor: () => undefined,
        addressesLoading: false,
        addressesError: null,
        onRetryAddresses: () => {},
        activeExactOutpoint,
        preparedOutpoint: null,
        coinMode: 'auto',
        utxosLoading,
        utxosError: null,
        onRetryUtxos: () => {},
        onSelectExactOutpoint: () => {},
        onStartCombineMode: () => {},
        onPrepared: () => {},
      })
    }

    let tree = renderSection()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()

    expect(addWalletAddress).not.toHaveBeenCalled()
    expect(collectElements(tree).some(el => el.type === 'mock-list-skeleton')).toBe(true)
    expect(collectElements(tree).some(el => el.type === 'mock-password-field')).toBe(false)

    const exactCoin = makeCoin({ txid: '4'.repeat(64), vout: 0, address: makeDashAddress(140, 156) })
    utxos = [exactCoin]
    utxosLoading = false
    activeExactOutpoint = `${exactCoin.txid}:0`
    tree = renderSection()
    for (const effect of harness.pendingEffects.splice(0)) effect()
    await flushPromises()

    expect(addWalletAddress).not.toHaveBeenCalled()
    expect(collectElements(tree).some(el => el.type === 'mock-list-skeleton')).toBe(false)
  })

  it('expires stale preparedCoin when walletDataRevision advances without it and releases auto-lock when entering combine mode', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-revision-expire-and-unlock'
    const exactCoin = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 160), satoshis: 100_000_000_000n, isLocked: false })
    const spentPreparedCoin = makeCoin({
      txid: '9'.repeat(64),
      vout: 1,
      address: makeDashAddress(140, 161),
      satoshis: 100_000_000_000n,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    const spentPreparedOutpoint = `${spentPreparedCoin.txid}:1`
    let currentUtxos: SelectableUtxo[] = [exactCoin]
    let walletDataRevision = 1
    const setUtxoLocked = vi.fn().mockResolvedValue(undefined)
    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({ type: dto.type, collateral: dto.collateral! })),
    )

    mockWizardModules({
      utxos: () => currentUtxos,
      previewMasternodeRegistration,
      setUtxoLocked,
      walletDataRevision: () => walletDataRevision,
    })

    const { draftStore, settle, remount } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 2,
      preparedOutpoint: spentPreparedOutpoint,
      preparedCoin: spentPreparedCoin,
      preparedAtRevision: 1,
      draft: { ...seeded.draft, collateralSource: 'prepare', selectedCollateral: spentPreparedOutpoint },
    })

    // Revision 1 still preserves pending preparedCoin while UTXOs lag
    let { wizardEl, steps } = await settle()
    expect(wizardEl.props.currentStep).toBe(2)
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedCollateral).toBe(spentPreparedOutpoint)

    // Revision 2 arrives without the prepared coin -> stale synthetic coin expires and resets to Step 1
    walletDataRevision = 2
    ;({ wizardEl, steps } = await settle())
    expect(wizardEl.props.currentStep).toBe(1)
    expect(draftStore.getOrCreateRegisterWizardState(walletId, 'testnet')).toMatchObject({
      step: 1,
      preparedOutpoint: null,
      preparedCoin: null,
      preparedAtRevision: null,
      draft: expect.objectContaining({ selectedCollateral: '' }),
    })

    // Advancing past Step 1 auto-locks exactCoin; entering combine mode from another coin must unlock it
    ;({ wizardEl, steps } = await remount())
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(2)
    await flushPromises()
    expect(setUtxoLocked).toHaveBeenCalledWith(walletId, exactCoin.txid, 0, true)

    ;({ wizardEl, steps } = await settle())
    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(1)
    ;({ wizardEl, steps } = await settle())
    setUtxoLocked.mockClear()

    const prepEl = steps[1].content.props.prepareSection as React.ReactElement<Record<string, unknown>>
    ;(prepEl.props.onStartCombineMode as (options?: { skipAutoUnlock?: boolean }) => void)()
    await flushPromises()
    expect(setUtxoLocked).toHaveBeenCalledWith(walletId, exactCoin.txid, 0, false)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('registers in a single transaction in Automatic mode without an existing exact UTXO and previews live keys and internalCollateral', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-auto-single-tx-flow'
    const largeCoin = makeCoin({
      txid: '2'.repeat(64),
      vout: 0,
      address: makeDashAddress(140, 170),
      satoshis: 150_000_000_000n,
      height: 200,
      confirmations: 10,
      isLocked: false,
    })
    const internalCollateralAddress = makeDashAddress(140, 171)
    const changeAddress = makeDashAddress(140, 172)
    const proTxHash = '9'.repeat(64)
    const setUtxoLocked = vi.fn().mockResolvedValue(undefined)
    const sendTransaction = vi.fn()
    const addWalletAddress = vi.fn()
    const recordPendingMasternode = vi.fn()
    const signAndBroadcastMasternodeRegistration = vi.fn().mockResolvedValue({
      proTxHash,
      fee: 684n,
      peersAcked: 2,
    })
    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({
        type: dto.type,
        collateral: { txid: '0'.repeat(64), vout: 0 },
        internalCollateral: true,
        collateralAddress: internalCollateralAddress,
        inputs: [
          {
            role: 'input',
            address: largeCoin.address,
            amount: largeCoin.satoshis,
            unit: 'duffs',
            reference: `${largeCoin.txid}:0`,
          },
        ],
        outputs: [
          {
            role: 'recipient',
            address: internalCollateralAddress,
            amount: 100_000_000_000n,
            unit: 'duffs',
            reference: null,
          },
          {
            role: 'change',
            address: changeAddress,
            amount: 49_999_999_316n,
            unit: 'duffs',
            reference: null,
          },
        ],
        feeDuffs: 684n,
        unsignedHex: '03000100',
      })),
    )

    mockWizardModules({
      utxos: [largeCoin],
      previewMasternodeRegistration,
      setUtxoLocked,
      addWalletAddress,
      sendTransaction,
      signAndBroadcastMasternodeRegistration,
      recordPendingMasternode,
    })

    const { draftStore, settle, settleTree } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 1,
      draft: {
        ...seeded.draft,
        collateralSource: 'auto',
        selectedCollateral: '',
        feeSourceMode: 'address',
        feeSourceAddress: makeDashAddress(140, 173),
      },
    })

    let { wizardEl, steps } = await settle()
    expect(steps[1].canAdvance).toBe(true)
    expect(addWalletAddress).not.toHaveBeenCalled()
    expect(sendTransaction).not.toHaveBeenCalled()
    expect(previewMasternodeRegistration).toHaveBeenCalledWith(
      walletId,
      expect.objectContaining({ collateral: null, fundingSource: null }),
    )

    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(2)
    ;({ wizardEl, steps } = await settle())
    expect(wizardEl.props.currentStep).toBe(2)
    expect(sendTransaction).not.toHaveBeenCalled()
    expect(setUtxoLocked).not.toHaveBeenCalled()
    expect((steps[2].content.props.keyPreview as MasternodeRegistrationPreviewDto).operatorPublicKey).toBe('ab'.repeat(48))
    expect((steps[2].content.props.keyPreview as MasternodeRegistrationPreviewDto).collateralAddress).toBe(internalCollateralAddress)

    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(4)
    ;({ wizardEl, steps } = await settle())
    expect(wizardEl.props.currentStep).toBe(4)
    expect(previewMasternodeRegistration).toHaveBeenLastCalledWith(
      walletId,
      expect.objectContaining({ collateral: null, fundingSource: null }),
    )
    const reviewEl = steps[4].content as React.ReactElement<Record<string, unknown>>
    expect(reviewEl.props.customFeeError).toBeNull()
    expect((reviewEl.props.preview as MasternodeRegistrationPreviewDto).unsignedHex).toBe('03000100')
    expect((reviewEl.props.preview as MasternodeRegistrationPreviewDto).internalCollateral).toBe(true)

    const singleTxReviewMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, reviewEl.props as unknown as Parameters<typeof RegisterStepReview>[0]),
    )
    expect(singleTxReviewMarkup).toContain(REGISTER_WIZARD_COPY.singleTxCollateralReviewValue)
    expect(singleTxReviewMarkup).toContain(internalCollateralAddress)
    expect(singleTxReviewMarkup).toContain(changeAddress)
    expect(singleTxReviewMarkup).toContain(`${largeCoin.txid}:0`)
    expect(singleTxReviewMarkup).toContain(`${davToDash(100_000_000_000n)} ${DASH_UNIT}`)
    expect(singleTxReviewMarkup).toContain(`${davToDash(49_999_999_316n)} ${DASH_UNIT}`)
    expect(singleTxReviewMarkup).not.toContain(REGISTER_WIZARD_COPY.customFeesCheckboxLabel)

    ;(reviewEl.props.onPasswordChange as (value: string) => void)('secret')
    ;({ wizardEl } = await settle())
    expect(wizardEl.props.submitDisabled).toBe(false)

    await (wizardEl.props.onSubmit as () => Promise<void>)()
    await flushPromises()
    const finalTree = await settleTree()
    const doneEl = collectElements(finalTree).find(el => el.type === 'mock-wizard-done')

    expect(signAndBroadcastMasternodeRegistration).toHaveBeenCalledWith(walletId, '03000100', 'secret')
    expect(recordPendingMasternode).toHaveBeenCalledWith(
      walletId,
      expect.objectContaining({
        proTxHash,
        collateralTxid: proTxHash,
        collateralVout: 0,
        collateralAddress: internalCollateralAddress,
      }),
    )
    expect(doneEl?.props.result).toMatchObject({ proTxHash })
    expect(doneEl?.props.collateralAddress).toBe(internalCollateralAddress)

    draftStore.clearRegisterWizardDraft(walletId)
  })

  it('funds single-tx registration from user-picked UTXOs in Manual select-coins mode and preserves draft fields across mode switches', async () => {
    const harness = createHookHarness()
    setupMockedReact(harness)

    const walletId = 'wallet-manual-select-coins-flow'
    const coinA = makeCoin({ txid: '1'.repeat(64), vout: 0, address: makeDashAddress(140, 180), satoshis: 60_000_000_000n })
    const coinB = makeCoin({ txid: '2'.repeat(64), vout: 1, address: makeDashAddress(140, 181), satoshis: 55_000_000_000n })
    const coinC = makeCoin({ txid: '3'.repeat(64), vout: 0, address: makeDashAddress(140, 182), satoshis: 90_000_000_000n })
    const internalCollateralAddress = makeDashAddress(140, 183)
    const proTxHash = '8'.repeat(64)
    const recordPendingMasternode = vi.fn()
    const signAndBroadcastMasternodeRegistration = vi.fn().mockResolvedValue({
      proTxHash,
      fee: 720n,
      peersAcked: 3,
    })
    const previewMasternodeRegistration = vi.fn().mockImplementation((_walletId: string, dto: MasternodeRegistrationDto) =>
      Promise.resolve(makePreview({
        type: dto.type,
        collateral: { txid: '0'.repeat(64), vout: 0 },
        internalCollateral: dto.collateral == null,
        collateralAddress: dto.collateral == null ? internalCollateralAddress : null,
        feeDuffs: 720n,
        unsignedHex: '03000200',
      })),
    )

    mockWizardModules({
      utxos: [coinA, coinB, coinC],
      previewMasternodeRegistration,
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
      signAndBroadcastMasternodeRegistration,
      recordPendingMasternode,
    })

    const { draftStore, settle, settleTree } = await loadWizardHarness(walletId, harness)
    const seeded = draftStore.createInitialRegisterWizardState('testnet', true)
    draftStore.saveRegisterWizardState(walletId, {
      ...seeded,
      step: 1,
      draft: {
        ...seeded.draft,
        collateralSource: 'select-coins',
        selectedFundingOutpoints: [`${coinA.txid}:0`],
        manualTxid: 'f'.repeat(64),
        manualVout: '3',
      },
    })

    let { wizardEl, steps } = await settle()
    expect(steps[1].canAdvance).toBe(false)

    const updateDraft = steps[1].content.props.updateDraft as (patch: Partial<RegisterWizardDraft>) => void
    updateDraft({
      selectedFundingOutpoints: [`${coinA.txid}:0`, `${coinB.txid}:1`],
    })
    ;({ wizardEl, steps } = await settle())
    expect(steps[1].canAdvance).toBe(true)
    expect(previewMasternodeRegistration).toHaveBeenLastCalledWith(
      walletId,
      expect.objectContaining({
        collateral: null,
        fundingSource: {
          kind: 'outpoints',
          outpoints: [
            { txid: coinA.txid, vout: 0 },
            { txid: coinB.txid, vout: 1 },
          ],
        },
      }),
    )

    updateDraft({ collateralSource: 'manual' })
    ;({ steps } = await settle())
    expect((steps[1].content.props.draft as RegisterWizardDraft).manualTxid).toBe('f'.repeat(64))
    expect((steps[1].content.props.draft as RegisterWizardDraft).selectedFundingOutpoints).toEqual([
      `${coinA.txid}:0`,
      `${coinB.txid}:1`,
    ])

    updateDraft({ collateralSource: 'select-coins' })
    ;({ wizardEl, steps } = await settle())
    expect(steps[1].canAdvance).toBe(true)

    ;(wizardEl.props.onStepChange as (nextStep: number) => void)(4)
    ;({ wizardEl, steps } = await settle())
    expect(wizardEl.props.currentStep).toBe(4)
    expect(previewMasternodeRegistration).toHaveBeenLastCalledWith(
      walletId,
      expect.objectContaining({
        collateral: null,
        fundingSource: {
          kind: 'outpoints',
          outpoints: [
            { txid: coinA.txid, vout: 0 },
            { txid: coinB.txid, vout: 1 },
          ],
        },
      }),
    )

    const reviewEl = steps[4].content as React.ReactElement<Record<string, unknown>>
    ;(reviewEl.props.onPasswordChange as (value: string) => void)('secret')
    ;({ wizardEl } = await settle())
    expect(wizardEl.props.submitDisabled).toBe(false)

    await (wizardEl.props.onSubmit as () => Promise<void>)()
    await flushPromises()
    const finalTree = await settleTree()
    const doneEl = collectElements(finalTree).find(el => el.type === 'mock-wizard-done')

    expect(signAndBroadcastMasternodeRegistration).toHaveBeenCalledWith(walletId, '03000200', 'secret')
    expect(recordPendingMasternode).toHaveBeenCalledWith(
      walletId,
      expect.objectContaining({
        proTxHash,
        collateralTxid: proTxHash,
        collateralVout: 0,
        collateralAddress: internalCollateralAddress,
      }),
    )
    expect(doneEl?.props.collateralAddress).toBe(internalCollateralAddress)

    draftStore.clearRegisterWizardDraft(walletId)
  })
})
