import { describe, expect, it } from 'vitest'
import {
  COINJOIN_COLLATERAL_AMOUNT,
  COINJOIN_DENOM_OUTPUTS_THRESHOLD,
  COINJOIN_DENOMINATIONS,
  COINJOIN_MAX_COLLATERAL_AMOUNT,
  COINJOIN_MIN_MIXING_BALANCE,
  COINJOIN_SMALLEST_DENOMINATION,
} from '../../src/main/src/constants/coinjoin'
import type { MixedUtxo } from '../../src/main/src/types/CoinJoin'
import {
  amountToDenominationBit,
  averageAnonymizedRounds,
  collateralChange,
  computeCoinJoinProgress,
  defaultCoinJoinSettings,
  denominationBitToAmount,
  feeForSize,
  isCollateralAmount,
  isDenominated,
  isDustAtDiscardRate,
  isFullyMixed,
  minValueToMix,
  normalizedAnonymizedBalance,
  planCollaterals,
  planDenominations,
  planMixedSweep,
  saltedHashIsOdd,
  saltFromDisplayHex,
  saltToDisplayHex,
  selectMixedCoins,
  sweepSize,
  validateCoinJoinSettings,
} from '../../src/main/src/utils/coinjoin'
import {
  decodeDsc,
  decodeDsq,
  decodeDsqInv,
  decodeDssu,
  dsqHash,
  dsqSignatureHash,
  encodeDsa,
  encodeDsc,
  encodeDsq,
  encodeDsqInventory,
  encodeDss,
  encodeDssu,
  isDsqTimeOutOfBounds,
} from '../../src/main/p2p/coinjoin/messages'

const GOLDEN_PROGRESS_VECTORS = [
  { name: 'zero_balance', balance: 0n, anonymizable: 0n, anonymized: 0n, denominated: 0n, normalized: 0n, rounds: 4, targetDash: 1000, overall: 0, denomPct: 0, partialPct: 0, mixedPct: 0 },
  { name: 'nothing_mixed_yet', balance: 500000000n, anonymizable: 500000000n, anonymized: 0n, denominated: 0n, normalized: 0n, rounds: 4, targetDash: 1000, overall: 0, denomPct: 0, partialPct: 0, mixedPct: 0 },
  { name: 'half_denominated', balance: 500000000n, anonymizable: 500000000n, anonymized: 0n, denominated: 250000000n, normalized: 0n, rounds: 4, targetDash: 1000, overall: 7.1500001, denomPct: 50, partialPct: 0, mixedPct: 0 },
  { name: 'fully_denominated_no_rounds', balance: 200020000n, anonymizable: 200020000n, anonymized: 0n, denominated: 200020000n, normalized: 0n, rounds: 4, targetDash: 1000, overall: 14.29, denomPct: 100, partialPct: 0, mixedPct: 0 },
  { name: 'partially_mixed_two_of_four', balance: 200020000n, anonymizable: 200020000n, anonymized: 0n, denominated: 200020000n, normalized: 100010000n, rounds: 4, targetDash: 1000, overall: 42.8699989, denomPct: 100, partialPct: 50, mixedPct: 0 },
  { name: 'some_fully_mixed', balance: 300030000n, anonymizable: 200020000n, anonymized: 100010000n, denominated: 300030000n, normalized: 200020000n, rounds: 4, targetDash: 1000, overall: 61.9199982, denomPct: 100, partialPct: 66.6666641, mixedPct: 33.3333321 },
  { name: 'all_fully_mixed', balance: 300030000n, anonymizable: 0n, anonymized: 300030000n, denominated: 300030000n, normalized: 300030000n, rounds: 4, targetDash: 1000, overall: 100, denomPct: 100, partialPct: 100, mixedPct: 100 },
  { name: 'target_caps_max', balance: 5000000000n, anonymizable: 4000000000n, anonymized: 1000000000n, denominated: 3000000000n, normalized: 1500000000n, rounds: 4, targetDash: 20, overall: 71.4400024, denomPct: 100, partialPct: 75, mixedPct: 50 },
  { name: 'rounds_two', balance: 110001100n, anonymizable: 110001100n, anonymized: 0n, denominated: 110001100n, normalized: 55000550n, rounds: 2, targetDash: 1000, overall: 40, denomPct: 100, partialPct: 50, mixedPct: 0 },
  { name: 'rounds_sixteen', balance: 110001100n, anonymizable: 100001000n, anonymized: 10000100n, denominated: 110001100n, normalized: 30000000n, rounds: 16, targetDash: 1000, overall: 29.1999989, denomPct: 100, partialPct: 27.2724533, mixedPct: 9.090909 },
  { name: 'odd_values', balance: 123456789n, anonymizable: 98765432n, anonymized: 1234567n, denominated: 87654321n, normalized: 4321234n, rounds: 5, targetDash: 1000, overall: 13.9800005, denomPct: 87.6543198, partialPct: 4.32123375, mixedPct: 1.23456693 },
  { name: 'tiny_wallet', balance: 140001n, anonymizable: 140001n, anonymized: 0n, denominated: 100001n, normalized: 0n, rounds: 4, targetDash: 1000, overall: 10.21, denomPct: 71.428772, partialPct: 0, mixedPct: 0 },
] as const

describe('coinjoin denominations and constants', () => {
  it('matches Dash Core standard denominations and collateral bounds', () => {
    expect(COINJOIN_MIN_MIXING_BALANCE).toBe(140_001n)
    expect(COINJOIN_COLLATERAL_AMOUNT).toBe(10_000n)
    expect(COINJOIN_MAX_COLLATERAL_AMOUNT).toBe(40_000n)
    expect(COINJOIN_SMALLEST_DENOMINATION).toBe(100_001n)
    expect(isDenominated(100_001n)).toBe(true)
    expect(isDenominated(100_000n)).toBe(false)
    expect(amountToDenominationBit(1_000_010_000n)).toBe(1)
    expect(amountToDenominationBit(100_001n)).toBe(16)
    expect(amountToDenominationBit(100_000n)).toBe(0)
    expect(denominationBitToAmount(4)).toBe(10_000_100n)
    expect(denominationBitToAmount(3)).toBeNull()
    expect(denominationBitToAmount(0)).toBeNull()
    expect(minValueToMix(false)).toBe(140_001n)
    expect(minValueToMix(true)).toBe(100_001n)
  })
})

describe('coinjoin progress formula', () => {
  it('matches all 12 dash-qt golden vectors exactly in float32', () => {
    for (const v of GOLDEN_PROGRESS_VECTORS) {
      const p = computeCoinJoinProgress({
        balanceDuffs: v.balance,
        anonymizableDuffs: v.anonymizable,
        anonymizedDuffs: v.anonymized,
        denominatedDuffs: v.denominated,
        normalizedAnonymizedDuffs: v.normalized,
        rounds: v.rounds,
        targetDash: v.targetDash,
      })
      expect(p.overallPercent, `${v.name}: overall`).toBe(Math.fround(v.overall))
      expect(p.denominatedPercent, `${v.name}: denom`).toBe(Math.fround(v.denomPct))
      expect(p.partiallyMixedPercent, `${v.name}: partial`).toBe(Math.fround(v.partialPct))
      expect(p.mixedPercent, `${v.name}: mixed`).toBe(Math.fround(v.mixedPct))
    }
  })

  it('computes normalized balance and average rounds', () => {
    const coins = [
      { valueDuffs: 100_001_000n, rounds: 2 },
      { valueDuffs: 10_000_100n, rounds: 4 },
    ]
    expect(normalizedAnonymizedBalance(coins, 4)).toBe(50_000_500n + 10_000_100n)
    expect(averageAnonymizedRounds([2, 4, 3])).toBe(3)
    expect(averageAnonymizedRounds([])).toBe(0)
  })
})

describe('coinjoin salt coin-flip rule', () => {
  it('converts display salt hex to internal bytes and back', () => {
    const internal = new Uint8Array(32)
    internal[0] = 0xab
    const displayHex = saltToDisplayHex(internal)
    expect(displayHex.endsWith('ab')).toBe(true)
    expect(saltFromDisplayHex(displayHex)).toEqual(internal)
    expect(saltFromDisplayHex('zz')).toBeNull()
  })

  it('enforces target + random rounds and coin-flip between them', () => {
    const saltHex = '42'.repeat(32)
    const txid = '07'.repeat(32)
    expect(isFullyMixed(3, 4, txid, 1, saltHex)).toBe(false)
    expect(isFullyMixed(7, 4, txid, 1, saltHex)).toBe(true)
    expect(isFullyMixed(4, 4, txid, 1, saltHex)).toBe(saltedHashIsOdd(txid, 1, saltHex))

    let oddCount = 0
    for (let vout = 0; vout < 200; vout++) {
      if (saltedHashIsOdd('01'.repeat(32), vout, saltHex)) oddCount += 1
    }
    expect(oddCount).toBeGreaterThanOrEqual(60)
    expect(oddCount).toBeLessThanOrEqual(140)
  })
})

describe('coinjoin planners and settings', () => {
  it('plans denominations from 1 DASH conserving value', () => {
    const plan = planDenominations(
      { amountDuffs: 100_000_000n, inputs: 1 },
      100_000_000_000n,
      true,
      [0, 0, 0, 0, 0],
      50,
      300,
      1_000n,
    )
    expect(plan).not.toBeNull()
    expect(plan!.invalid).toBe(false)
    expect(plan!.outputs[0]).toBe(COINJOIN_MAX_COLLATERAL_AMOUNT)
    expect(plan!.outputs.slice(1).every(v => isDenominated(v))).toBe(true)
    expect(plan!.outputs.length).toBeLessThanOrEqual(COINJOIN_DENOM_OUTPUTS_THRESHOLD)
    const total = plan!.outputs.reduce((a, b) => a + b, 0n) + plan!.feeDuffs + (plan!.changeDuffs ?? 0n)
    expect(total).toBe(100_000_000n)
    expect(isDustAtDiscardRate(1_819n)).toBe(true)
    expect(isDustAtDiscardRate(1_820n)).toBe(false)
    expect(feeForSize(1_500n, 1)).toBe(2n)
  })

  it('plans collateral cases and sweep chunks', () => {
    const p1 = planCollaterals({ amountDuffs: 1_000_000n, inputs: 1 }, false, 1_000n)
    expect(p1?.outputs[0]).toBe(COINJOIN_MAX_COLLATERAL_AMOUNT)
    expect(p1?.changeDuffs).toBeNull()

    const p2 = planCollaterals({ amountDuffs: 45_000n, inputs: 1 }, false, 1_000n)
    expect(p2?.outputs.length).toBe(2)
    expect(isCollateralAmount(p2!.outputs[0])).toBe(true)

    expect(collateralChange(40_000n)).toBe(30_000n)
    expect(collateralChange(19_999n)).toBeNull()

    const values = Array.from({ length: 1_203 }, () => COINJOIN_DENOMINATIONS[4])
    values.push(900n)
    const chunks = planMixedSweep(values, 1_000n)
    expect(chunks.length).toBe(3)
    expect(chunks[0].coins.length).toBe(500)
    expect(chunks[2].coins.length).toBe(203)
    expect(chunks[0].feeDuffs).toBe(feeForSize(1_000n, sweepSize(500)))
  })

  it('validates settings ranges and keeps CoinJoin off by default', () => {
    const defaults = defaultCoinJoinSettings('w1', 'a'.repeat(64))
    expect(defaults.enabled).toBe(false)
    expect(() => validateCoinJoinSettings(defaults)).not.toThrow()
    expect(() => validateCoinJoinSettings({ ...defaults, targetRounds: 17 })).toThrow('targetRounds')
    expect(() => validateCoinJoinSettings({ ...defaults, denominationGoal: 301 })).toThrow('denominationGoal')
    expect(() => validateCoinJoinSettings({ ...defaults, parallelSessions: 11 })).toThrow('parallelSessions')
    expect(() => validateCoinJoinSettings({ ...defaults, targetAmountDuffs: 100_000_000n })).toThrow('targetAmountDuffs')
  })
})

describe('mixed coin selection', () => {
  const mkUtxo = (index: number, satoshis: bigint, rounds: number, isFullyMixed = rounds >= 4): MixedUtxo => ({
    txid: index.toString(16).padStart(64, '0'),
    vout: 0,
    satoshis,
    address: `yAddr${index}`,
    height: 100,
    timestamp: null,
    confirmations: 10,
    isLocked: false,
    denominationDuffs: satoshis,
    rounds,
    isFullyMixed,
    isCollateral: false,
  })

  it('turns excess into leftover fee instead of creating change', () => {
    const coins = [
      mkUtxo(1, 100_001_000n, 4, true),
      mkUtxo(2, 100_001_000n, 0, false),
    ]
    const result = selectMixedCoins(coins, 90_000_000n, count => BigInt(count) * 148n + 34n)
    expect(result.inputs.length).toBe(1)
    expect(result.leftoverFeeDuffs).toBe(100_001_000n - 90_000_000n - 182n)
    expect(result.totalFeeDuffs).toBe(result.baseFeeDuffs + result.leftoverFeeDuffs)
    expect(result.privacyWarning).toBe(false)
  })

  it('flags privacy warning when 10 or more mixed inputs are combined', () => {
    const coins = Array.from({ length: 12 }, (_, i) => mkUtxo(i + 1, 100_001n, 5, true))
    const result = selectMixedCoins(coins, 1_000_000n, count => BigInt(count) * 148n + 34n)
    expect(result.inputs.length).toBeGreaterThanOrEqual(10)
    expect(result.privacyWarning).toBe(true)
  })
})

describe('p2p coinjoin wire codecs', () => {
  it('round-trips dsq, dssu, dsc, and dsq inventory and enforces version/range checks', () => {
    const dsaOld = encodeDsa({ denom: 4, collateralTx: new Uint8Array([1, 2, 3]), flags: 0 }, 70233)
    const dsaNew = encodeDsa({ denom: 4, collateralTx: new Uint8Array([1, 2, 3]), flags: 1 }, 70242)
    expect(dsaNew.length).toBe(dsaOld.length + 1)

    const queue = {
      denom: 2,
      proTxHash: new Uint8Array(32).fill(3),
      time: 1_700_000_000n,
      ready: true,
      signature: new Uint8Array(96).fill(9),
    }
    const encoded = encodeDsq(queue)
    expect(encoded.length).toBe(142)
    expect(decodeDsq(encoded)).toEqual(queue)
    const unsigned = { ...queue, signature: new Uint8Array(0) }
    expect(dsqSignatureHash(queue)).toEqual(dsqSignatureHash(unsigned))
    expect(dsqHash(queue)).not.toEqual(dsqHash(unsigned))
    expect(isDsqTimeOutOfBounds(1_700_000_000n, 1_700_000_030n)).toBe(false)
    expect(isDsqTimeOutOfBounds(1_700_000_000n, 1_700_000_031n)).toBe(true)

    const dssu = { sessionId: 42, state: 'queue' as const, kind: 'accepted' as const, message: 'no_error' as const }
    expect(decodeDssu(encodeDssu(dssu))).toEqual(dssu)
    const badDssu = encodeDssu(dssu)
    new DataView(badDssu.buffer).setInt32(4, 9, true)
    expect(() => decodeDssu(badDssu)).toThrow('state 9 out of range')

    const dsc = encodeDsc(7, 'success')
    expect(decodeDsc(dsc)).toEqual({ sessionId: 7, message: 'success' })

    const h1 = new Uint8Array(32).fill(2)
    const h2 = new Uint8Array(32).fill(3)
    expect(decodeDsqInv(encodeDsqInventory([h1, h2]))).toEqual([h1, h2])

    expect(() => encodeDss(Array.from({ length: 181 }, () => new Uint8Array([1])))).toThrow('exceeds max input count')
  })
})
