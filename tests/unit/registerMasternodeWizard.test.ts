import { sha256 } from '@noble/hashes/sha2.js'
import { createBase58check } from '@scure/base'
import { ThemeProvider } from 'dash-ui-kit/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MasternodeRegistrationPreviewDto, MasternodeRegistrationResult, SelectableUtxo } from '@renderer/api/types'
import { RegisterStepAddresses, RegisterStepReview, RegisterWizardDone } from '@renderer/components/pages/masternodes/nodes/RegisterWizardSteps'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import { REGISTER_WIZARD_COPY } from '@renderer/constants/masternodeRegistration'
import type { RegisterWizardDraft, RegisterWizardValidation } from '@renderer/types/MasternodeRegistrationWizard'
import { buildKeyPreviewRegistrationDto } from '@renderer/utils/masternodeActions'
import { createInitialRegisterDraft } from '@renderer/utils/masternodeRegistrationDraft'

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

  it('returns null when no coin is selected or collateral is still confirming', () => {
    const draft = createInitialRegisterDraft('testnet')
    expect(buildKeyPreviewRegistrationDto({
      draft,
      selectedCoin: null,
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toBeNull()

    expect(buildKeyPreviewRegistrationDto({
      draft,
      selectedCoin: makeCoin({ height: 0, confirmations: 0 }),
      defaultPayoutAddress: defaultPayout,
      network: 'testnet',
    })).toBeNull()
  })

  it('builds a Regular preview DTO with wallet-derived null keys and valid external overrides', () => {
    const coin = makeCoin()
    const baseDraft = createInitialRegisterDraft('testnet')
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
    expect(previewDto?.platformNodeId).toBe('1'.repeat(40))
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
    expect(populatedDto?.platformNodeId).toBe(customNodeId)
    expect(populatedDto?.platformP2PPort).toBe(26656)
    expect(populatedDto?.platformHttpPort).toBe(443)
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

  it('renders custom checkboxes and full live key preview values on Step 2', () => {
    const keyPreview = makePreview({ ownerKeyIndex: 2, votingKeyIndex: 2, operatorKeyIndex: 2 })
    const markup = renderWithTheme(
      React.createElement(RegisterStepAddresses, {
        ...sharedProps,
        keyPreview,
        keyPreviewLoading: false,
        keyPreviewError: null,
      }),
    )

    expect(markup).toContain(REGISTER_WIZARD_COPY.customAddressCheckboxLabel)
    expect(markup).toContain(REGISTER_WIZARD_COPY.customPublicKeyCheckboxLabel)
    expect(markup).toContain(defaultPayout)
    expect(markup).toContain(keyPreview.ownerAddress)
    expect(markup).toContain(keyPreview.votingAddress)
    expect(markup).toContain(keyPreview.operatorPublicKey)
    expect(markup).toContain(`${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}2`)
    expect(markup).toContain('M12.5 3.5L3.5 12.5')
    expect(markup).toContain('cx="4.75"')
    expect(markup).toContain('cx="11.25"')
    expect(markup).not.toContain('M7.22656 17')
    expect(markup).not.toContain('role="radiogroup"')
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
  })

  it('renders full Collateral address in Review and Done summary views', () => {
    const collateralAddr = makeDashAddress(140, 9)
    const reviewMarkup = renderWithTheme(
      React.createElement(RegisterStepReview, {
        ...sharedProps,
        validation: makeValidation({ selectedCoin: makeCoin({ address: collateralAddr }) }),
        activeCollateral: `${'a'.repeat(64)}:0`,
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
        canBroadcast: true,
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
})
