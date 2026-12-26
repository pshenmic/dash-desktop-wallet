import { sha256 } from '@noble/hashes/sha2.js'
import { createBase58check } from '@scure/base'
import { ThemeProvider } from 'dash-ui-kit/react'
import React, { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListedUtxo } from '@renderer/api/types'
import { DASH_UNIT } from '@renderer/constants/balance'
import { UNLOCK_REGISTRATION_COINS_COPY } from '@renderer/constants/masternodeRegistration'
import type { RegisterWizardValidation } from '@renderer/types/MasternodeRegistrationWizard'
import { davToDash } from '@renderer/utils/balance'
import { createInitialRegisterDraft } from '@renderer/utils/masternodeRegistrationDraft'

const mocks = vi.hoisted(() => ({
  stateIndex: 0,
  states: [] as unknown[],
  refIndex: 0,
  refs: [] as Array<{ current: unknown }>,
  setUtxoLocked: vi.fn(),
  invalidateAsyncCache: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      const idx = mocks.stateIndex++
      if (!(idx in mocks.states)) {
        mocks.states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial
      }
      return [
        mocks.states[idx],
        (update: T | ((prev: T) => T)) => {
          mocks.states[idx] = typeof update === 'function'
            ? (update as (prev: T) => T)(mocks.states[idx] as T)
            : update
        },
      ]
    },
    useRef: <T,>(initial: T) => {
      const idx = mocks.refIndex++
      if (!(idx in mocks.refs)) mocks.refs[idx] = { current: initial }
      return mocks.refs[idx]
    },
    useMemo: <T,>(factory: () => T) => factory(),
    useEffect: () => {},
  }
})

vi.mock('@renderer/api', () => ({
  API: {
    setUtxoLocked: mocks.setUtxoLocked,
  },
}))
vi.mock('@renderer/hooks/useAsyncWithCache', () => ({
  invalidateAsyncCache: mocks.invalidateAsyncCache,
}))
vi.mock('@renderer/components/ui/Toast', () => ({
  toast: {
    success: mocks.toastSuccess,
    warning: mocks.toastWarning,
    error: mocks.toastError,
  },
}))
vi.mock('@renderer/components/ui/Modal', () => ({
  default: ({
    open,
    title,
    description,
    children,
  }: {
    open: boolean
    title: string
    description?: string
    children?: ReactNode
  }) => (open
    ? React.createElement('div', { 'data-testid': 'unlock-modal' },
        React.createElement('h2', null, title),
        description ? React.createElement('p', null, description) : null,
        children,
      )
    : null),
}))

import { RegisterStepCollateral } from '@renderer/components/pages/masternodes/nodes/RegisterWizardSteps'
import UnlockRegistrationCoinsModal from '@renderer/components/pages/masternodes/nodes/UnlockRegistrationCoinsModal'
import {
  analyzeRegistrationLockedCoins,
  calculateSelectedUnlockTotal,
  formatRegistrationLockedCoinsNotice,
  prepOutpointKey,
  preselectRegistrationLockedCoins,
  requiredCollateralDuffs,
  unlockSelectedRegistrationCoins,
} from '@renderer/utils/masternodeCollateralPrep'

vi.stubGlobal('React', React)

const base58check = createBase58check(sha256)

function makeDashAddress(version: number, fill: number): string {
  const payload = new Uint8Array(21)
  payload[0] = version
  payload.fill(fill, 1)
  return base58check.encode(payload)
}

function makeListedUtxo(overrides: Partial<ListedUtxo> = {}): ListedUtxo {
  return {
    txid: 'a'.repeat(64),
    vout: 0,
    address: makeDashAddress(140, 1),
    satoshis: 50_000_000_000n,
    height: 120,
    timestamp: null,
    confirmations: 8,
    isLocked: true,
    collateral: false,
    ...overrides,
  }
}

function makeValidation(overrides: Partial<RegisterWizardValidation> = {}): RegisterWizardValidation {
  return {
    step1Error: null,
    step2Error: null,
    step3Error: null,
    dto: null,
    selectedCoin: null,
    manualOutpointMissingFromWallet: false,
    ...overrides,
  }
}

function renderMarkup(element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(ThemeProvider, { initialTheme: 'dark', children: element }),
  )
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...collectElements(node.props.children as ReactNode)]
}

describe('Registration locked coins detection and preselection', () => {
  const regularRequired = requiredCollateralDuffs('Regular')

  beforeEach(() => {
    mocks.stateIndex = 0
    mocks.states = []
    mocks.refIndex = 0
    mocks.refs = []
    mocks.setUtxoLocked.mockReset()
    mocks.invalidateAsyncCache.mockReset()
    mocks.toastSuccess.mockReset()
    mocks.toastWarning.mockReset()
    mocks.toastError.mockReset()
  })

  it('computes unlockedSpendableDuffs vs lockedNonCollateralDuffs and lockedCollateralDuffs and formats shortfall notices', () => {
    const unlocked = makeListedUtxo({ txid: '1'.repeat(64), satoshis: 30_000_000_000n, isLocked: false, collateral: false })
    const unlockedCollateral = makeListedUtxo({ txid: '2'.repeat(64), satoshis: 100_000_000_000n, isLocked: false, collateral: true })
    const lockedSafe = makeListedUtxo({ txid: '3'.repeat(64), satoshis: 80_000_000_000n, isLocked: true, collateral: false })
    const lockedActiveCollateral = makeListedUtxo({ txid: '4'.repeat(64), satoshis: 100_000_000_000n, isLocked: true, collateral: true })

    const summary = analyzeRegistrationLockedCoins(
      [unlocked, unlockedCollateral, lockedSafe, lockedActiveCollateral],
      regularRequired,
    )
    expect(summary.unlockedSpendableDuffs).toBe(30_000_000_000n)
    expect(summary.lockedNonCollateralDuffs).toBe(80_000_000_000n)
    expect(summary.lockedCollateralDuffs).toBe(100_000_000_000n)
    expect(summary.totalLockedDuffs).toBe(180_000_000_000n)
    expect(summary.shortfallDuffs).toBe(70_000_000_000n)
    expect(summary.nonCollateralCoversShortfall).toBe(true)
    expect(summary.totalLockedCoversShortfall).toBe(true)
    expect(summary.shouldShowNotice).toBe(true)
    expect(formatRegistrationLockedCoinsNotice(summary)).toBe(
      `${davToDash(180_000_000_000n)} ${DASH_UNIT} is locked in Coin Control — unlocking covers the amount needed.`,
    )

    const partialSummary = analyzeRegistrationLockedCoins(
      [
        unlocked,
        makeListedUtxo({ txid: '5'.repeat(64), satoshis: 25_000_000_000n, isLocked: true, collateral: false }),
      ],
      regularRequired,
    )
    expect(partialSummary.shouldShowNotice).toBe(true)
    expect(partialSummary.totalLockedCoversShortfall).toBe(false)
    expect(formatRegistrationLockedCoinsNotice(partialSummary)).toContain('partially covers')

    const sufficientUnlocked = analyzeRegistrationLockedCoins(
      [
        makeListedUtxo({ txid: '6'.repeat(64), satoshis: 120_000_000_000n, isLocked: false, collateral: false }),
        lockedSafe,
      ],
      regularRequired,
    )
    expect(sufficientUnlocked.shortfallDuffs).toBe(0n)
    expect(sufficientUnlocked.shouldShowNotice).toBe(false)

    const noLocked = analyzeRegistrationLockedCoins([unlocked], regularRequired)
    expect(noLocked.shortfallDuffs).toBe(70_000_000_000n)
    expect(noLocked.shouldShowNotice).toBe(false)
  })

  it('auto-preselects minimal non-collateral locked coins for shortfall and never preselects active collateral', () => {
    const activeCollateral = makeListedUtxo({
      txid: 'a'.repeat(64),
      vout: 0,
      satoshis: 100_000_000_000n,
      isLocked: true,
      collateral: true,
    })
    const safeLarge = makeListedUtxo({
      txid: 'b'.repeat(64),
      vout: 1,
      satoshis: 45_000_000_000n,
      isLocked: true,
      collateral: false,
    })
    const safeMedium = makeListedUtxo({
      txid: 'c'.repeat(64),
      vout: 0,
      satoshis: 30_000_000_000n,
      isLocked: true,
      collateral: false,
    })
    const safeSmall = makeListedUtxo({
      txid: 'd'.repeat(64),
      vout: 2,
      satoshis: 10_000_000_000n,
      isLocked: true,
      collateral: false,
    })

    const picked = preselectRegistrationLockedCoins(
      [safeSmall, activeCollateral, safeMedium, safeLarge],
      70_000_000_000n,
    )
    expect(picked).toEqual([prepOutpointKey(safeLarge), prepOutpointKey(safeMedium)])
    expect(picked).not.toContain(prepOutpointKey(activeCollateral))

    const pickedWhenShort = preselectRegistrationLockedCoins(
      [activeCollateral, safeSmall],
      90_000_000_000n,
    )
    expect(pickedWhenShort).toEqual([prepOutpointKey(safeSmall)])
    expect(pickedWhenShort).not.toContain(prepOutpointKey(activeCollateral))

    const totals = calculateSelectedUnlockTotal(
      [activeCollateral, safeLarge, safeMedium, safeSmall],
      new Set(picked),
    )
    expect(totals.count).toBe(2)
    expect(totals.totalDuffs).toBe(75_000_000_000n)
    expect(totals.hasActiveCollateral).toBe(false)
  })

  it('renders locked coins warning banner and Unlock coins button on Step 2 in both Automatic and Manual modes', () => {
    const unlocked = makeListedUtxo({ txid: '1'.repeat(64), satoshis: 20_000_000_000n, isLocked: false, collateral: false })
    const locked = makeListedUtxo({ txid: '2'.repeat(64), satoshis: 90_000_000_000n, isLocked: true, collateral: false })
    const baseStepProps = {
      draft: createInitialRegisterDraft('testnet'),
      updateDraft: () => {},
      validation: makeValidation({
        unlockedSpendableDuffs: 20_000_000_000n,
        autoCollateralShortfallDuffs: 80_000_000_000n,
      }),
      network: 'testnet' as const,
      defaultPayoutAddress: makeDashAddress(140, 9),
      addressOptions: [],
      badgeFor: () => undefined,
      addressesLoading: false,
      addressesError: null,
      onRetryAddresses: () => {},
      activeCollateral: '',
      walletUtxos: [unlocked, locked],
      utxosLoading: false,
      utxosError: null,
      preparedOutpoint: null,
      prepareSection: React.createElement('div', null, 'PREP'),
      onRetryUtxos: () => {},
    }

    mocks.stateIndex = 0
    mocks.states = []
    const autoMarkup = renderMarkup(
      React.createElement(RegisterStepCollateral, {
        ...baseStepProps,
        resolvedCollateralSource: 'auto',
      }),
    )
    expect(autoMarkup).toContain('is locked in Coin Control')
    expect(autoMarkup).toContain(UNLOCK_REGISTRATION_COINS_COPY.noticeButton)

    mocks.stateIndex = 0
    mocks.states = []
    const manualMarkup = renderMarkup(
      React.createElement(RegisterStepCollateral, {
        ...baseStepProps,
        draft: { ...baseStepProps.draft, collateralSource: 'manual' },
        resolvedCollateralSource: 'manual',
      }),
    )
    expect(manualMarkup).toContain('is locked in Coin Control')
    expect(manualMarkup).toContain(UNLOCK_REGISTRATION_COINS_COPY.noticeButton)
  })
})

describe('UnlockRegistrationCoinsModal UI and unlock submission', () => {
  beforeEach(() => {
    mocks.stateIndex = 0
    mocks.states = []
    mocks.refIndex = 0
    mocks.refs = []
    mocks.setUtxoLocked.mockReset()
    mocks.invalidateAsyncCache.mockReset()
    mocks.toastSuccess.mockReset()
    mocks.toastWarning.mockReset()
    mocks.toastError.mockReset()
  })

  it('renders full addresses, outpoints, confirmations, preselected non-collateral total, and unchecked active collateral warning', () => {
    const safeAddr = makeDashAddress(140, 21)
    const collatAddr = makeDashAddress(140, 22)
    const safeCoin = makeListedUtxo({
      txid: 'b'.repeat(64),
      vout: 1,
      address: safeAddr,
      satoshis: 85_000_000_000n,
      confirmations: 14,
      isLocked: true,
      collateral: false,
    })
    const activeCollatCoin = makeListedUtxo({
      txid: 'c'.repeat(64),
      vout: 0,
      address: collatAddr,
      satoshis: 100_000_000_000n,
      confirmations: 42,
      isLocked: true,
      collateral: true,
    })

    const markup = renderMarkup(
      React.createElement(UnlockRegistrationCoinsModal, {
        open: true,
        walletId: 'wallet-1',
        utxos: [activeCollatCoin, safeCoin],
        shortfallDuffs: 80_000_000_000n,
        badgeFor: addr => (addr === safeAddr ? 'Vault #1' : undefined),
        onClose: () => {},
        onUnlocked: () => {},
      }),
    )

    expect(markup).toContain(UNLOCK_REGISTRATION_COINS_COPY.modalTitle)
    expect(markup).toContain(safeAddr)
    expect(markup).toContain('Vault #1')
    expect(markup).toContain(`${safeCoin.txid}:1`)
    expect(markup).toContain('14 confirmations')
    expect(markup).toContain(collatAddr)
    expect(markup).toContain(`${activeCollatCoin.txid}:0`)
    expect(markup).toContain('42 confirmations')
    expect(markup).toContain(UNLOCK_REGISTRATION_COINS_COPY.activeCollateralBadge)
    expect(markup).toContain(UNLOCK_REGISTRATION_COINS_COPY.activeCollateralWarning)
    expect(markup).toContain(`1 · ${davToDash(85_000_000_000n)} ${DASH_UNIT}`)
    expect(markup).toContain(`${davToDash(80_000_000_000n)} ${DASH_UNIT}`)
    expect(markup).toContain(`${UNLOCK_REGISTRATION_COINS_COPY.unlockButtonPrefix} (1)`)
    expect(markup).toContain(UNLOCK_REGISTRATION_COINS_COPY.cancelButton)
  })

  it('unlocks each selected coin via API.setUtxoLocked, refreshes UTXOs, shows toast, and closes modal', async () => {
    mocks.setUtxoLocked.mockResolvedValue(undefined)
    const coinA = makeListedUtxo({ txid: '1'.repeat(64), vout: 0, satoshis: 45_000_000_000n, isLocked: true, collateral: false })
    const coinB = makeListedUtxo({ txid: '2'.repeat(64), vout: 2, satoshis: 40_000_000_000n, isLocked: true, collateral: false })
    const activeCollat = makeListedUtxo({ txid: '3'.repeat(64), vout: 0, satoshis: 100_000_000_000n, isLocked: true, collateral: true })
    const onClose = vi.fn()
    const onUnlocked = vi.fn()

    const renderModal = () => {
      mocks.stateIndex = 0
      mocks.refIndex = 0
      return UnlockRegistrationCoinsModal({
        open: true,
        walletId: 'wallet-unlock-ok',
        utxos: [activeCollat, coinA, coinB],
        shortfallDuffs: 80_000_000_000n,
        badgeFor: () => undefined,
        onClose,
        onUnlocked,
      })
    }

    const tree = renderModal()
    const actionsEl = collectElements(tree).find(
      el => (el.props.primary as { label?: string } | undefined)?.label === 'Unlock selected (2)',
    )
    expect(actionsEl).toBeDefined()
    const primary = actionsEl!.props.primary as { onClick: () => Promise<void> | void }

    await primary.onClick()

    expect(mocks.setUtxoLocked).toHaveBeenCalledTimes(2)
    expect(mocks.setUtxoLocked).toHaveBeenNthCalledWith(1, 'wallet-unlock-ok', coinA.txid, 0, false)
    expect(mocks.setUtxoLocked).toHaveBeenNthCalledWith(2, 'wallet-unlock-ok', coinB.txid, 2, false)
    expect(mocks.invalidateAsyncCache).toHaveBeenCalledWith('receiveAddress', 'wallet-unlock-ok')
    expect(onUnlocked).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(mocks.toastSuccess).toHaveBeenCalledWith(`Unlocked ${davToDash(85_000_000_000n)} ${DASH_UNIT}.`)
  })

  it('handles partial unlock errors cleanly by refreshing UTXOs, keeping failed coins selected, and keeping modal open', async () => {
    const coinA = makeListedUtxo({ txid: '4'.repeat(64), vout: 0, satoshis: 50_000_000_000n, isLocked: true, collateral: false })
    const coinB = makeListedUtxo({ txid: '5'.repeat(64), vout: 1, satoshis: 40_000_000_000n, isLocked: true, collateral: false })
    mocks.setUtxoLocked
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Database lock busy'))

    const direct = await unlockSelectedRegistrationCoins('wallet-partial', [coinA, coinB])
    expect(direct.unlockedCoins).toEqual([coinA])
    expect(direct.unlockedDuffs).toBe(50_000_000_000n)
    expect(direct.failed).toEqual([{ coin: coinB, error: 'Database lock busy' }])

    mocks.setUtxoLocked.mockReset()
    mocks.setUtxoLocked
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Database lock busy'))

    const onClose = vi.fn()
    const onUnlocked = vi.fn()
    const renderModal = () => {
      mocks.stateIndex = 0
      mocks.refIndex = 0
      return UnlockRegistrationCoinsModal({
        open: true,
        walletId: 'wallet-partial-ui',
        utxos: [coinA, coinB],
        shortfallDuffs: 85_000_000_000n,
        badgeFor: () => undefined,
        onClose,
        onUnlocked,
      })
    }

    let tree = renderModal()
    const actionsEl = collectElements(tree).find(
      el => (el.props.primary as { label?: string } | undefined)?.label === 'Unlock selected (2)',
    )!
    await (actionsEl.props.primary as { onClick: () => Promise<void> | void }).onClick()

    expect(onUnlocked).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    expect(mocks.toastWarning).toHaveBeenCalledTimes(1)

    tree = renderModal()
    const retryActionsEl = collectElements(tree).find(
      el => (el.props.primary as { label?: string } | undefined)?.label === 'Unlock selected (1)',
    )
    expect(retryActionsEl).toBeDefined()
  })
})
