import { describe, expect, it, vi } from 'vitest'
import type { WalletAddressDto } from '@renderer/api/types'
import {
  COLLATERAL_PREP_FEE_BUFFER_DUFFS,
  COLLATERAL_PREP_UTXO_LIST_CLASS,
} from '@renderer/constants/masternodeCollateralPrep'
import type { FeeSelectableUtxo } from '@renderer/types/MasternodeRegistrationWizard'

const lockMocks = vi.hoisted(() => ({
  setUtxoLocked: vi.fn(),
  invalidateAsyncCache: vi.fn(),
}))

vi.mock('@renderer/api', () => ({
  API: {
    setUtxoLocked: lockMocks.setUtxoLocked,
  },
}))
vi.mock('@renderer/hooks/useAsyncWithCache', () => ({
  invalidateAsyncCache: lockMocks.invalidateAsyncCache,
}))

import {
  analyzeRegistrationLockedCoins,
  autoSelectCollateralPrepUtxos,
  buildEffectiveLockedCoinsSummary,
  defaultCollateralLabel,
  displayedCollateralCoinsSelection,
  ensurePreparedCollateralUtxo,
  fallbackCollateralTargetAddress,
  formatRegistrationLockedCoinsNotice,
  isExactCollateralCoin,
  isSufficientPrepCoin,
  isSuitableGreenUtxo,
  lockCollateralOutpoint,
  markOutpointLockedInUtxos,
  nextCollateralLabelOnAddressChange,
  pickFreshCollateralTargetAddress,
  planCollateralInvoiceSync,
  prepOutpointKey,
  requiredCollateralDuffs,
  resolveCollateralPrepSelectedKeys,
  resolveCreatedCollateralOutpoint,
  spendablePrepTotal,
  spendablePrepUtxos,
  summarizeCollateralPrepSelection,
  unifiedCollateralStepCoins,
  unlockCollateralOutpoint,
} from '@renderer/utils/masternodeCollateralPrep'

function addr(address: string, overrides: Partial<WalletAddressDto> = {}): WalletAddressDto {
  return {
    walletId: 'w1',
    accountId: 0,
    address,
    derivationPath: "m/44'/1'/0'/0/0",
    index: 0,
    isChange: 0,
    isUsed: false,
    balance: 0n,
    txCount: 0,
    label: null,
    usdBalance: null,
    ...overrides,
  }
}

function coin(
  txid: string,
  vout: number,
  satoshis: bigint,
  overrides: Partial<FeeSelectableUtxo> = {},
): FeeSelectableUtxo {
  return {
    txid,
    vout,
    address: 'yTestAddress1',
    satoshis,
    height: 100,
    timestamp: null,
    confirmations: 6,
    isLocked: false,
    collateral: false,
    ...overrides,
  }
}

describe('masternodeCollateralPrep', () => {
  it('filters out locked and existing collateral coins, preferring confirmed then largest', () => {
    const coins = [
      coin('a'.repeat(64), 0, 60_000_000_000n, { height: 0, confirmations: 0 }),
      coin('b'.repeat(64), 0, 50_000_000_000n, { isLocked: true }),
      coin('c'.repeat(64), 0, 100_000_000_000n, { collateral: true }),
      coin('d'.repeat(64), 1, 30_000_000_000n),
      coin('e'.repeat(64), 0, 80_000_000_000n),
    ]

    const spendable = spendablePrepUtxos(coins)
    expect(spendable.map(prepOutpointKey)).toEqual([
      `${'e'.repeat(64)}:0`,
      `${'d'.repeat(64)}:1`,
      `${'a'.repeat(64)}:0`,
    ])
    expect(spendablePrepTotal(coins)).toBe(170_000_000_000n)
  })

  it('auto-selects minimal coins covering collateral plus fee buffer', () => {
    const coins = [
      coin('1'.repeat(64), 0, 60_000_000_000n),
      coin('2'.repeat(64), 0, 40_000_000_000n),
      coin('3'.repeat(64), 0, 10_000_000_000n),
    ]

    const picked = autoSelectCollateralPrepUtxos(coins, requiredCollateralDuffs('Regular'), 1_000n)
    expect(picked).toEqual([
      `${'1'.repeat(64)}:0`,
      `${'2'.repeat(64)}:0`,
      `${'3'.repeat(64)}:0`,
    ])

    const largeSingle = [coin('4'.repeat(64), 0, 150_000_000_000n)]
    expect(autoSelectCollateralPrepUtxos(largeSingle, requiredCollateralDuffs('Regular'), 1_000n)).toEqual([
      `${'4'.repeat(64)}:0`,
    ])
  })

  it('prefers confirmed coins when they suffice even if a larger pending coin exists', () => {
    const confirmedA = coin('1'.repeat(64), 0, 60_000_000_000n)
    const confirmedB = coin('2'.repeat(64), 0, 45_000_000_000n)
    const pendingLarge = coin('3'.repeat(64), 0, 200_000_000_000n, { height: 0, confirmations: 0 })

    expect(
      autoSelectCollateralPrepUtxos(
        [pendingLarge, confirmedB, confirmedA],
        requiredCollateralDuffs('Regular'),
        1_000n,
      ),
    ).toEqual([
      `${'1'.repeat(64)}:0`,
      `${'2'.repeat(64)}:0`,
    ])
  })

  it('drops small confirmed coins and picks minimal largest-first set when pending coins are needed', () => {
    const smallConfirmed = Array.from({ length: 29 }, (_, idx) =>
      coin(`${idx.toString(16).padStart(2, '0')}${'a'.repeat(62)}`, 0, 93_307_118n),
    )
    const pendingLargeA = coin('b'.repeat(64), 1, 277_894_589_257n, { height: 0, confirmations: 0 })
    const pendingLargeB = coin('c'.repeat(64), 0, 122_200_000_000n, { height: 0, confirmations: 0 })

    expect(
      autoSelectCollateralPrepUtxos(
        [...smallConfirmed, pendingLargeB, pendingLargeA],
        requiredCollateralDuffs('Evo'),
      ),
    ).toEqual([
      `${'b'.repeat(64)}:1`,
      `${'c'.repeat(64)}:0`,
    ])
  })

  it('breaks amount ties in favor of confirmed coins and returns all spendable coins when total is short', () => {
    const pendingTie = coin('1'.repeat(64), 0, 60_000_000_000n, { height: 0, confirmations: 0 })
    const confirmedTie = coin('2'.repeat(64), 0, 60_000_000_000n)
    const pendingLarge = coin('3'.repeat(64), 0, 350_000_000_000n, { height: 0, confirmations: 0 })

    expect(
      autoSelectCollateralPrepUtxos(
        [pendingTie, confirmedTie, pendingLarge],
        requiredCollateralDuffs('Evo'),
        1_000n,
      ),
    ).toEqual([
      `${'3'.repeat(64)}:0`,
      `${'2'.repeat(64)}:0`,
    ])

    const shortConfirmed = coin('4'.repeat(64), 0, 10_000_000_000n)
    const shortPending = coin('5'.repeat(64), 0, 20_000_000_000n, { height: 0, confirmations: 0 })
    expect(
      autoSelectCollateralPrepUtxos(
        [shortConfirmed, shortPending],
        requiredCollateralDuffs('Regular'),
        1_000n,
      ),
    ).toEqual([
      `${'5'.repeat(64)}:0`,
      `${'4'.repeat(64)}:0`,
    ])
  })

  it('computes shortfall and change accurately across selection states', () => {
    const coins = [
      coin('1'.repeat(64), 0, 60_000_000_000n),
      coin('2'.repeat(64), 0, 50_000_000_000n),
    ]
    const required = requiredCollateralDuffs('Regular')

    const missingPrincipal = summarizeCollateralPrepSelection(
      coins,
      new Set([`${'1'.repeat(64)}:0`]),
      required,
      null,
    )
    expect(missingPrincipal.enough).toBe(false)
    expect(missingPrincipal.shortfallDuffs).toBe(40_000_000_000n)
    expect(missingPrincipal.changeDuffs).toBeNull()

    const enough = summarizeCollateralPrepSelection(
      coins,
      new Set([`${'1'.repeat(64)}:0`, `${'2'.repeat(64)}:0`]),
      required,
      1_200n,
    )
    expect(enough.enough).toBe(true)
    expect(enough.shortfallDuffs).toBe(0n)
    expect(enough.changeDuffs).toBe(10_000_000_000n - 1_200n)
  })

  it('resolves exact created output index from updated UTXOs or falls back to :0', () => {
    const txid = 'f'.repeat(64)
    const evoAmount = requiredCollateralDuffs('Evo')
    expect(
      resolveCreatedCollateralOutpoint(txid, evoAmount, [
        coin(txid, 0, 5_000_000_000n),
        coin(txid, 1, evoAmount),
      ]),
    ).toBe(`${txid}:1`)

    expect(resolveCreatedCollateralOutpoint(txid, evoAmount, [])).toBe(`${txid}:0`)
  })

  it('picks first clean unclaimed fresh receiving address ignoring raw address.label, or null when none remain', () => {
    const claimed = new Set(['yClaimed1'])
    const labels = new Map<string, string>([['yLabeledMap1', 'From request']])
    const receiving = [
      addr('yUsed1', { isUsed: true, txCount: 1 }),
      addr('yClaimed1', { index: 1 }),
      addr('yLabeledMap1', { index: 2 }),
      addr('yCleanWithRawLabel', { index: 3, label: 'Ignored legacy label' }),
      addr('yCleanUnused1', { index: 4 }),
    ]

    expect(pickFreshCollateralTargetAddress(receiving, claimed, labels)).toBe('yCleanWithRawLabel')
    expect(
      pickFreshCollateralTargetAddress(
        [
          addr('yClaimed1'),
          addr('yLabeledMap1'),
        ],
        claimed,
        labels,
      ),
    ).toBeNull()
    expect(fallbackCollateralTargetAddress([
      addr('yUsedFallback', { isUsed: true, txCount: 1 }),
      addr('yClaimed1', { index: 1 }),
    ])).toBe('yClaimed1')
  })

  it('syncs collateral label across labeled and unlabeled address switches', () => {
    const badges = new Map<string, string>([
      ['yInvoiceAddr', 'Freelance Invoice #104'],
    ])
    const badgeFor = (address: string) => badges.get(address.trim())

    expect(
      nextCollateralLabelOnAddressChange(
        'yClean1',
        'yInvoiceAddr',
        'Regular masternode collateral',
        badgeFor,
        'Regular',
      ),
    ).toBe('Freelance Invoice #104')

    expect(
      nextCollateralLabelOnAddressChange(
        'yInvoiceAddr',
        'yClean2',
        'Freelance Invoice #104',
        badgeFor,
        'Regular',
      ),
    ).toBe(defaultCollateralLabel('Regular'))

    expect(
      nextCollateralLabelOnAddressChange(
        'yClean1',
        'yClean2',
        'My Node #2',
        badgeFor,
        'Regular',
      ),
    ).toBe('My Node #2')

    expect(
      nextCollateralLabelOnAddressChange(
        'yClean1',
        'yClean2',
        '   ',
        badgeFor,
        'Evo',
      ),
    ).toBe(defaultCollateralLabel('Evo'))
  })

  it('classifies exact collateral coins, sufficient prep coins, and suitable green UTXOs', () => {
    const required = requiredCollateralDuffs('Regular')
    const exactUnlocked = coin('a'.repeat(64), 0, required)
    const exactLocked = coin('b'.repeat(64), 0, required, { isLocked: true })
    const exactExistingCollateral = coin('c'.repeat(64), 0, required, { collateral: true })
    const sufficientCoin = coin('d'.repeat(64), 0, required + COLLATERAL_PREP_FEE_BUFFER_DUFFS)
    const sufficientLocked = coin('e'.repeat(64), 0, required + COLLATERAL_PREP_FEE_BUFFER_DUFFS, { isLocked: true })
    const slightlyShort = coin('f'.repeat(64), 0, required + COLLATERAL_PREP_FEE_BUFFER_DUFFS - 1n)

    expect(isExactCollateralCoin(exactUnlocked, required)).toBe(true)
    expect(isExactCollateralCoin(exactLocked, required)).toBe(true)
    expect(isExactCollateralCoin(exactExistingCollateral, required)).toBe(false)
    expect(isExactCollateralCoin(sufficientCoin, required)).toBe(false)

    expect(isSufficientPrepCoin(sufficientCoin, required)).toBe(true)
    expect(isSufficientPrepCoin(exactUnlocked, required)).toBe(false)
    expect(isSufficientPrepCoin(sufficientLocked, required)).toBe(false)
    expect(isSufficientPrepCoin(exactExistingCollateral, required)).toBe(false)
    expect(isSufficientPrepCoin(slightlyShort, required)).toBe(false)

    expect(isSuitableGreenUtxo(exactUnlocked, required)).toBe(true)
    expect(isSuitableGreenUtxo(exactLocked, required)).toBe(true)
    expect(isSuitableGreenUtxo(sufficientCoin, required)).toBe(true)
    expect(isSuitableGreenUtxo(sufficientLocked, required)).toBe(false)
    expect(isSuitableGreenUtxo(exactExistingCollateral, required)).toBe(false)
    expect(isSuitableGreenUtxo(slightlyShort, required)).toBe(false)
  })

  it('orders unified collateral step coins with exact confirmed first, exact confirming, then remaining spendable largest-first', () => {
    const required = requiredCollateralDuffs('Regular')
    const confirmingExact = coin('1'.repeat(64), 0, required, { height: 0, confirmations: 0 })
    const confirmedExact = coin('2'.repeat(64), 0, required, { height: 120 })
    const lockedExact = coin('3'.repeat(64), 0, required, { height: 100, isLocked: true })
    const existingCollateral = coin('4'.repeat(64), 0, required, { height: 100, collateral: true })
    const lockedLarge = coin('5'.repeat(64), 0, 200_000_000_000n, { height: 100, isLocked: true })
    const confirmingLarge = coin('6'.repeat(64), 0, 150_000_000_000n, { height: 0, confirmations: 0 })
    const confirmedSmall = coin('7'.repeat(64), 0, 40_000_000_000n, { height: 100 })
    const confirmedLarge = coin('8'.repeat(64), 0, 120_000_000_000n, { height: 100 })

    const ordered = unifiedCollateralStepCoins(
      [
        confirmingExact,
        existingCollateral,
        lockedLarge,
        confirmingLarge,
        confirmedSmall,
        confirmedExact,
        confirmedLarge,
        lockedExact,
      ],
      required,
    )

    expect(ordered.map(prepOutpointKey)).toEqual([
      `${'2'.repeat(64)}:0`,
      `${'3'.repeat(64)}:0`,
      `${'1'.repeat(64)}:0`,
      `${'8'.repeat(64)}:0`,
      `${'7'.repeat(64)}:0`,
      `${'6'.repeat(64)}:0`,
    ])
  })

  it('plans Receive invoice creation, rename replacement, and deletion without touching raw address labels', () => {
    const required = requiredCollateralDuffs('Regular')
    const existing = [
      { id: 42, address: 'yExisting', label: 'Old Invoice', amountDuffs: 25_000_000n },
    ]

    expect(planCollateralInvoiceSync('yFresh', 'Node #1', required, existing)).toEqual({
      deleteRequestId: null,
      createRequest: { label: 'Node #1', amountDuffs: required },
    })

    expect(planCollateralInvoiceSync('yFresh', '   ', required, existing)).toEqual({
      deleteRequestId: null,
      createRequest: null,
    })

    expect(planCollateralInvoiceSync('yExisting', ' Old Invoice ', required, existing)).toEqual({
      deleteRequestId: null,
      createRequest: null,
    })

    expect(planCollateralInvoiceSync('yExisting', 'Renamed Collateral', required, existing)).toEqual({
      deleteRequestId: 42,
      createRequest: { label: 'Renamed Collateral', amountDuffs: 25_000_000n },
    })

    expect(planCollateralInvoiceSync('yExisting', '   ', required, existing)).toEqual({
      deleteRequestId: 42,
      createRequest: null,
    })
  })

  it('resolves selected keys cleanly in auto-select vs manual mode', () => {
    const coins = [
      coin('1'.repeat(64), 0, 80_000_000_000n),
      coin('2'.repeat(64), 0, 50_000_000_000n),
    ]
    const required = requiredCollateralDuffs('Regular')

    expect(
      resolveCollateralPrepSelectedKeys('auto', coins, required, [`${'2'.repeat(64)}:0`]),
    ).toEqual([`${'1'.repeat(64)}:0`, `${'2'.repeat(64)}:0`])

    expect(
      resolveCollateralPrepSelectedKeys('manual', coins, required, [
        `${'2'.repeat(64)}:0`,
        `${'9'.repeat(64)}:0`,
      ]),
    ).toEqual([`${'2'.repeat(64)}:0`])
  })

  it('locks and unlocks collateral outpoint then invalidates receiveAddress cache', async () => {
    lockMocks.setUtxoLocked.mockReset().mockResolvedValue(undefined)
    lockMocks.invalidateAsyncCache.mockReset()

    const txid = 'a'.repeat(64)
    await lockCollateralOutpoint('wallet-1', { txid, vout: 1 })

    expect(lockMocks.setUtxoLocked).toHaveBeenCalledWith('wallet-1', txid, 1, true)
    expect(lockMocks.invalidateAsyncCache).toHaveBeenCalledWith('receiveAddress', 'wallet-1')

    await unlockCollateralOutpoint('wallet-1', { txid, vout: 1 })
    expect(lockMocks.setUtxoLocked).toHaveBeenCalledWith('wallet-1', txid, 1, false)
    expect(lockMocks.invalidateAsyncCache).toHaveBeenCalledTimes(2)
  })

  it('marks only the matching outpoint as locked in a UTXO list', () => {
    const first = coin('1'.repeat(64), 0, 100_000_000_000n, { isLocked: false })
    const target = coin('2'.repeat(64), 1, 100_000_000_000n, { isLocked: false })
    const sameTxOtherVout = coin('2'.repeat(64), 0, 5_000_000_000n, { isLocked: false })

    const updated = markOutpointLockedInUtxos([first, target, sameTxOtherVout], '2'.repeat(64), 1)
    expect(updated[0].isLocked).toBe(false)
    expect(updated[1].isLocked).toBe(true)
    expect(updated[2].isLocked).toBe(false)
    expect(target.isLocked).toBe(false)
  })

  it('ensures prepared collateral UTXO is locked when present or prepended unconfirmed when lagging', () => {
    const txid = 'a'.repeat(64)
    const address = 'yPreparedAddr1'
    const satoshis = requiredCollateralDuffs('Regular')
    const other = coin('b'.repeat(64), 0, 50_000_000_000n, { isLocked: false })

    const present = ensurePreparedCollateralUtxo(
      [other, coin(txid, 1, satoshis, { address, isLocked: false })],
      { txid, vout: 1, address, satoshis },
    )
    expect(present).toHaveLength(2)
    expect(present[0].isLocked).toBe(false)
    expect(present[1]).toMatchObject({ txid, vout: 1, address, satoshis, isLocked: true })

    const fromEmpty = ensurePreparedCollateralUtxo([], { txid, vout: 0, address, satoshis })
    expect(fromEmpty).toHaveLength(1)
    expect(fromEmpty[0]).toMatchObject({
      txid,
      vout: 0,
      address,
      satoshis,
      height: 0,
      confirmations: 0,
      isLocked: true,
    })
    expect(fromEmpty[0].timestamp).toBeNull()

    const fromLagging = ensurePreparedCollateralUtxo([other], { txid, vout: 0, address, satoshis })
    expect(fromLagging).toHaveLength(2)
    expect(fromLagging[0]).toMatchObject({ txid, vout: 0, address, satoshis, height: 0, confirmations: 0, isLocked: true })
    expect(fromLagging[1]).toBe(other)
  })

  it('computes displayed selection count and duffs for exact vs combine modes and expands list height to 600px', () => {
    expect(COLLATERAL_PREP_UTXO_LIST_CLASS).toContain('max-h-[600px]')

    expect(
      displayedCollateralCoinsSelection(
        { satoshis: 100_000_000_000n },
        `${'a'.repeat(64)}:0`,
        { selectedCount: 2, selectedTotal: 150_000_000_000n },
      ),
    ).toEqual({ count: 1, totalDuffs: 100_000_000_000n })

    expect(
      displayedCollateralCoinsSelection(
        null,
        `${'a'.repeat(64)}:0`,
        { selectedCount: 2, selectedTotal: 150_000_000_000n },
      ),
    ).toEqual({ count: 0, totalDuffs: 0n })

    expect(
      displayedCollateralCoinsSelection(
        null,
        null,
        { selectedCount: 2, selectedTotal: 150_000_000_000n },
      ),
    ).toEqual({ count: 2, totalDuffs: 150_000_000_000n })
  })

  it('recomputes effective locked coins summary and formats all three shortfall notice variants', () => {
    const unlocked = coin('1'.repeat(64), 0, 20_000_000_000n, { isLocked: false })
    const lockedSafe = coin('2'.repeat(64), 0, 80_000_000_000n, { isLocked: true })
    const lockedActive = coin('3'.repeat(64), 0, 100_000_000_000n, { isLocked: true, collateral: true })
    const base = analyzeRegistrationLockedCoins([unlocked, lockedSafe, lockedActive], requiredCollateralDuffs('Regular'))

    const nonCollatCovers = buildEffectiveLockedCoinsSummary(base, 80_000_000_000n)
    expect(nonCollatCovers.nonCollateralCoversShortfall).toBe(true)
    expect(nonCollatCovers.totalLockedCoversShortfall).toBe(true)
    expect(formatRegistrationLockedCoinsNotice(nonCollatCovers)).toBe(
      '1800 Dash is locked in Coin Control — unlocking covers the 800 Dash needed.',
    )

    const needsActive = buildEffectiveLockedCoinsSummary(base, 90_000_000_000n)
    expect(needsActive.nonCollateralCoversShortfall).toBe(false)
    expect(needsActive.totalLockedCoversShortfall).toBe(true)
    expect(formatRegistrationLockedCoinsNotice(needsActive)).toBe(
      '1800 Dash is locked in Coin Control (including active masternode collateral) — unlocking covers the 900 Dash needed.',
    )

    const partialBase = analyzeRegistrationLockedCoins([unlocked, coin('4'.repeat(64), 0, 25_000_000_000n, { isLocked: true })], requiredCollateralDuffs('Regular'))
    const partial = buildEffectiveLockedCoinsSummary(partialBase, 80_000_000_000n)
    expect(partial.totalLockedCoversShortfall).toBe(false)
    expect(formatRegistrationLockedCoinsNotice(partial)).toBe(
      '250 Dash is locked in Coin Control — unlocking leaves 550 Dash more needed in this wallet.',
    )
  })
})
