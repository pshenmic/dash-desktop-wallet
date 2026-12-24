import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { DUFFS_PER_DASH } from '../constants/chain'
import {
  COINJOIN_COLLATERAL_AMOUNT,
  COINJOIN_DEFAULT_DENOM_CAP,
  COINJOIN_DEFAULT_DENOM_GOAL,
  COINJOIN_DEFAULT_PARALLEL_SESSIONS,
  COINJOIN_DEFAULT_ROUNDS,
  COINJOIN_DEFAULT_TARGET_DUFFS,
  COINJOIN_DENOM_OUTPUTS_THRESHOLD,
  COINJOIN_DENOMINATIONS,
  COINJOIN_DISCARD_FEE_PER_KB,
  COINJOIN_MAX_AMOUNT_DASH,
  COINJOIN_MAX_COLLATERAL_AMOUNT,
  COINJOIN_MAX_DENOMS,
  COINJOIN_MAX_ROUNDS,
  COINJOIN_MAX_SESSIONS,
  COINJOIN_MIN_AMOUNT_DASH,
  COINJOIN_MIN_DENOMS,
  COINJOIN_MIN_ROUNDS,
  COINJOIN_MIN_SESSIONS,
  COINJOIN_MIXED_INPUT_WARNING_COUNT,
  COINJOIN_P2PKH_INPUT_SIZE,
  COINJOIN_P2PKH_OUTPUT_SIZE,
  COINJOIN_RANDOM_ROUNDS,
  COINJOIN_SMALLEST_DENOMINATION,
  COINJOIN_SWEEP_MAX_INPUTS,
  COINJOIN_SWEEP_MIN_COIN,
  COINJOIN_TX_OVERHEAD,
} from '../constants/coinjoin'
import type {
  CoinJoinProgress,
  CoinJoinProgressInputs,
  CoinJoinSettings,
  CoinJoinSweepChunk,
  CoinJoinTally,
  CoinJoinTxPlan,
  MixedCoinSelectionResult,
  MixedUtxo,
} from '../types/CoinJoin'

export function isDenominated(amountDuffs: bigint): boolean {
  return COINJOIN_DENOMINATIONS.includes(amountDuffs)
}

export function isCollateralAmount(amountDuffs: bigint): boolean {
  return amountDuffs >= COINJOIN_COLLATERAL_AMOUNT && amountDuffs <= COINJOIN_MAX_COLLATERAL_AMOUNT
}

export function amountToDenominationBit(amountDuffs: bigint): number {
  const index = COINJOIN_DENOMINATIONS.indexOf(amountDuffs)
  return index >= 0 ? 1 << index : 0
}

export function denominationBitToAmount(denomBit: number): bigint | null {
  if (!Number.isInteger(denomBit) || denomBit <= 0 || (denomBit & (denomBit - 1)) !== 0) {
    return null
  }
  const index = Math.clz32(denomBit) === 31 ? 0 : 31 - Math.clz32(denomBit)
  return COINJOIN_DENOMINATIONS[index] ?? null
}

export function saltFromDisplayHex(hexStr: string): Uint8Array | null {
  if (hexStr.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(hexStr)) {
    return null
  }
  const display = hexToBytes(hexStr)
  return display.reverse()
}

export function saltToDisplayHex(internalSalt: Uint8Array): string {
  const copy = new Uint8Array(internalSalt)
  copy.reverse()
  return bytesToHex(copy)
}

export function saltedHashIsOdd(txidDisplayHex: string, vout: number, saltDisplayHex: string): boolean {
  if (txidDisplayHex.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(txidDisplayHex)) {
    throw new Error(`Invalid txid hex: ${txidDisplayHex}`)
  }
  const salt = saltFromDisplayHex(saltDisplayHex)
  if (!salt) {
    throw new Error('CoinJoin salt must be 64 hex characters')
  }
  const txidInternal = hexToBytes(txidDisplayHex).reverse()
  const payload = new Uint8Array(68)
  payload.set(txidInternal, 0)
  new DataView(payload.buffer).setUint32(32, vout, true)
  payload.set(salt, 36)
  const digest = sha256(payload)
  return (digest[0] & 1) === 1
}

export function isFullyMixed(
  rounds: number,
  targetRounds: number,
  txidDisplayHex: string,
  vout: number,
  saltDisplayHex: string,
): boolean {
  if (rounds < targetRounds) return false
  if (rounds < targetRounds + COINJOIN_RANDOM_ROUNDS) {
    return saltedHashIsOdd(txidDisplayHex, vout, saltDisplayHex)
  }
  return true
}

export function cappedRounds(rounds: number, targetRounds: number): number {
  return Math.min(rounds, targetRounds)
}

export function averageAnonymizedRounds(cappedValues: number[]): number {
  if (cappedValues.length === 0) return 0
  const total = cappedValues.reduce((sum, value) => sum + value, 0)
  return Math.fround(total / cappedValues.length)
}

export function normalizedAnonymizedBalance(
  coins: ReadonlyArray<{ valueDuffs: bigint; rounds: number }>,
  targetRounds: number,
): bigint {
  const denom = BigInt(Math.max(1, targetRounds))
  return coins.reduce((sum, coin) => {
    const clamped = BigInt(Math.max(0, Math.min(coin.rounds, targetRounds)))
    return sum + (coin.valueDuffs * clamped) / denom
  }, 0n)
}

export function maxToAnonymize(anonymizableDuffs: bigint, anonymizedDuffs: bigint, targetDash: number): bigint {
  const targetDuffs = BigInt(Math.max(0, targetDash)) * DUFFS_PER_DASH
  const sum = anonymizableDuffs + anonymizedDuffs
  return sum < targetDuffs ? sum : targetDuffs
}

export function computeCoinJoinProgress(inputs: CoinJoinProgressInputs): CoinJoinProgress {
  if (inputs.balanceDuffs === 0n) {
    return {
      overallPercent: 0,
      denominatedPercent: 0,
      partiallyMixedPercent: 0,
      mixedPercent: 0,
      maxToAnonymizeDuffs: 0n,
    }
  }

  const max = maxToAnonymize(inputs.anonymizableDuffs, inputs.anonymizedDuffs, inputs.targetDash)
  if (max === 0n) {
    return {
      overallPercent: 0,
      denominatedPercent: 0,
      partiallyMixedPercent: 0,
      mixedPercent: 0,
      maxToAnonymizeDuffs: 0n,
    }
  }

  const f = Math.fround
  const maxF = f(Number(max))
  const part = (value: bigint): number => {
    const ratio = f(f(Number(value)) / maxF)
    const clamped = ratio > 1 ? 1 : ratio
    return f(clamped * 100)
  }

  const denomPart = part(inputs.denominatedDuffs)
  const anonNormPart = part(inputs.normalizedAnonymizedDuffs)
  const anonFullPart = part(inputs.anonymizedDuffs)

  const denomWeight = f(1)
  const anonNormWeight = f(inputs.rounds)
  const anonFullWeight = f(2)
  const fullWeight = f(f(denomWeight + anonNormWeight) + anonFullWeight)
  const calc = (p: number, w: number): number =>
    f(Math.ceil(f(f(f(p * w) / fullWeight) * 100)) / 100)

  let overall = f(f(calc(denomPart, denomWeight) + calc(anonNormPart, anonNormWeight)) + calc(anonFullPart, anonFullWeight))
  if (overall >= 100) overall = 100

  return {
    overallPercent: overall,
    denominatedPercent: denomPart,
    partiallyMixedPercent: anonNormPart,
    mixedPercent: anonFullPart,
    maxToAnonymizeDuffs: max,
  }
}

export function compactSizeLen(count: number): number {
  if (count <= 0xfc) return 1
  if (count <= 0xffff) return 3
  if (count <= 0xffffffff) return 5
  return 9
}

export function feeForSize(feePerKb: bigint, sizeBytes: number): bigint {
  if (sizeBytes <= 0 || feePerKb <= 0n) return 0n
  const numerator = feePerKb * BigInt(sizeBytes)
  return (numerator + 999n) / 1000n
}

export function isDustAtDiscardRate(valueDuffs: bigint): boolean {
  return valueDuffs < feeForSize(COINJOIN_DISCARD_FEE_PER_KB, COINJOIN_P2PKH_OUTPUT_SIZE + COINJOIN_P2PKH_INPUT_SIZE)
}

export function minValueToMix(hasCollateralInputs: boolean): bigint {
  return COINJOIN_SMALLEST_DENOMINATION + (hasCollateralInputs ? 0n : COINJOIN_MAX_COLLATERAL_AMOUNT)
}

export function collateralChange(coinValueDuffs: bigint): bigint | null {
  return coinValueDuffs >= COINJOIN_COLLATERAL_AMOUNT * 2n
    ? coinValueDuffs - COINJOIN_COLLATERAL_AMOUNT
    : null
}

class TxBudget {
  readonly outputs: bigint[] = []

  constructor(
    private readonly amountInitial: bigint,
    private readonly inputs: number,
    private readonly feePerKb: bigint,
  ) {}

  private baseSize(): number {
    return COINJOIN_TX_OVERHEAD + compactSizeLen(this.inputs) + this.inputs * COINJOIN_P2PKH_INPUT_SIZE
  }

  private sizeWith(extra: number): number {
    const n = this.outputs.length + extra
    return this.baseSize() + compactSizeLen(n) + n * COINJOIN_P2PKH_OUTPUT_SIZE
  }

  private used(): bigint {
    return this.outputs.reduce((sum, value) => sum + value, 0n)
  }

  amountLeft(): bigint {
    return this.amountInitial - this.used() - feeForSize(this.feePerKb, this.sizeWith(0))
  }

  couldAdd(amounts: bigint[]): boolean {
    const fee = feeForSize(this.feePerKb, this.sizeWith(amounts.length))
    const adding = amounts.reduce((sum, value) => sum + value, 0n)
    return this.amountInitial - this.used() - adding - fee >= 0n
  }

  add(amount: bigint): boolean {
    if (!this.couldAdd([amount])) return false
    this.outputs.push(amount)
    return true
  }

  get count(): number {
    return this.outputs.length
  }

  finish(): CoinJoinTxPlan {
    const left = this.amountLeft()
    if (left < 0n) {
      return { feeDuffs: 0n, changeDuffs: null, outputs: this.outputs, invalid: true }
    }
    const baseFee = feeForSize(this.feePerKb, this.sizeWith(0))
    if (isDustAtDiscardRate(left)) {
      return { feeDuffs: baseFee + left, changeDuffs: null, outputs: this.outputs, invalid: false }
    }
    const fee = feeForSize(this.feePerKb, this.sizeWith(1))
    const change = left + baseFee - fee
    return { feeDuffs: fee, changeDuffs: change, outputs: this.outputs, invalid: false }
  }
}

export function planDenominations(
  tally: CoinJoinTally,
  balanceToDenominateDuffs: bigint,
  createCollateral: boolean,
  denomCounts: readonly [number, number, number, number, number],
  goal: number,
  hardCap: number,
  feePerKb: bigint,
): CoinJoinTxPlan | null {
  if (tally.inputs === 1 && isDenominated(tally.amountDuffs)) {
    return null
  }
  const counts = [...denomCounts]
  let remaining = balanceToDenominateDuffs
  const budget = new TxBudget(tally.amountDuffs, tally.inputs, feePerKb)
  if (createCollateral && !budget.add(COINJOIN_MAX_COLLATERAL_AMOUNT)) {
    return null
  }

  while (
    remaining > 0n &&
    budget.couldAdd([COINJOIN_SMALLEST_DENOMINATION]) &&
    budget.count < COINJOIN_DENOM_OUTPUTS_THRESHOLD
  ) {
    const before = budget.count
    for (let i = COINJOIN_DENOMINATIONS.length - 1; i >= 0; i--) {
      const value = COINJOIN_DENOMINATIONS[i]
      for (let j = 0; j < 11; j++) {
        if (
          remaining <= 0n ||
          counts[i] >= goal ||
          budget.count >= COINJOIN_DENOM_OUTPUTS_THRESHOLD ||
          !budget.couldAdd([value])
        ) {
          break
        }
        if (!budget.add(value)) return null
        counts[i] += 1
        remaining -= value
      }
      if (budget.amountLeft() === 0n || remaining <= 0n) break
    }
    if (budget.count === before) break
  }

  if (
    budget.couldAdd([COINJOIN_SMALLEST_DENOMINATION]) &&
    remaining >= COINJOIN_SMALLEST_DENOMINATION &&
    budget.count < COINJOIN_DENOM_OUTPUTS_THRESHOLD
  ) {
    const largest = COINJOIN_DENOMINATIONS[0]
    for (let i = 0; i < COINJOIN_DENOMINATIONS.length; i++) {
      if (remaining <= 0n) break
      const value = COINJOIN_DENOMINATIONS[i]
      const probe: bigint[] = []
      while (true) {
        probe.push(value)
        if (!budget.couldAdd(probe) || budget.count + probe.length > COINJOIN_DENOM_OUTPUTS_THRESHOLD) {
          probe.pop()
          break
        }
      }
      const byBalance = Number(remaining / value) + 1
      const toCreate = Math.min(probe.length, byBalance)
      for (let j = 0; j < toCreate; j++) {
        if (value !== largest && counts[i] >= hardCap) break
        if (!budget.add(value)) break
        counts[i] += 1
        remaining -= value
        if (budget.count >= COINJOIN_DENOM_OUTPUTS_THRESHOLD) break
      }
      if (budget.count >= COINJOIN_DENOM_OUTPUTS_THRESHOLD) break
    }
  }

  if ((createCollateral && budget.count === 1) || budget.count === 0) {
    return null
  }
  return budget.finish()
}

export function planCollaterals(
  tally: CoinJoinTally,
  tryDenominated: boolean,
  feePerKb: bigint,
): CoinJoinTxPlan | null {
  if (!tryDenominated && tally.inputs === 1 && isDenominated(tally.amountDuffs)) {
    return null
  }
  if (tally.inputs === 1 && isCollateralAmount(tally.amountDuffs)) {
    return null
  }
  const budget = new TxBudget(tally.amountDuffs, tally.inputs, feePerKb)
  if (!budget.couldAdd([COINJOIN_COLLATERAL_AMOUNT])) return null

  if (budget.couldAdd([COINJOIN_MAX_COLLATERAL_AMOUNT, COINJOIN_COLLATERAL_AMOUNT])) {
    budget.add(COINJOIN_MAX_COLLATERAL_AMOUNT)
    budget.outputs.push(0n)
    const left = budget.amountLeft() > 0n ? budget.amountLeft() : 0n
    budget.outputs[budget.outputs.length - 1] = isDenominated(left) ? left - 1n : left
  } else if (budget.couldAdd([COINJOIN_COLLATERAL_AMOUNT, COINJOIN_COLLATERAL_AMOUNT])) {
    budget.outputs.push(0n, 0n)
    const left = budget.amountLeft() > 0n ? budget.amountLeft() : 0n
    const each = left / 2n
    if (!isCollateralAmount(each)) return null
    budget.outputs[0] = each
    budget.outputs[1] = each
  } else {
    budget.outputs.push(0n)
    const left = budget.amountLeft() > 0n ? budget.amountLeft() : 0n
    if (!isCollateralAmount(left)) return null
    budget.outputs[0] = left
  }

  const plan = budget.finish()
  return plan.changeDuffs === null && !plan.invalid ? plan : null
}

export function sweepSize(inputs: number): number {
  return COINJOIN_TX_OVERHEAD + compactSizeLen(inputs) + inputs * COINJOIN_P2PKH_INPUT_SIZE + 1 + COINJOIN_P2PKH_OUTPUT_SIZE
}

export function planMixedSweep(
  values: readonly bigint[],
  feePerKb: bigint,
  maxInputs = COINJOIN_SWEEP_MAX_INPUTS,
): CoinJoinSweepChunk[] {
  const order = values
    .map((value, index) => ({ value, index }))
    .filter(item => item.value > COINJOIN_SWEEP_MIN_COIN)
    .sort((a, b) => (a.value < b.value ? 1 : a.value > b.value ? -1 : a.index - b.index))
    .map(item => item.index)

  const cap = Math.max(1, maxInputs)
  const chunks: CoinJoinSweepChunk[] = []
  for (let start = 0; start < order.length; start += cap) {
    const coins = order.slice(start, start + cap)
    const total = coins.reduce((sum, idx) => sum + values[idx], 0n)
    const fee = feeForSize(feePerKb, sweepSize(coins.length))
    if (total > fee) {
      chunks.push({ coins, amountDuffs: total - fee, feeDuffs: fee })
    }
  }
  return chunks
}

export function defaultCoinJoinSettings(walletId: string, saltHex: string, now = Date.now()): CoinJoinSettings {
  return {
    walletId,
    enabled: false,
    targetRounds: COINJOIN_DEFAULT_ROUNDS,
    targetAmountDuffs: COINJOIN_DEFAULT_TARGET_DUFFS,
    multiSession: false,
    parallelSessions: COINJOIN_DEFAULT_PARALLEL_SESSIONS,
    denominationCap: COINJOIN_DEFAULT_DENOM_CAP,
    denominationGoal: COINJOIN_DEFAULT_DENOM_GOAL,
    saltHex,
    updatedAt: now,
  }
}

export function validateCoinJoinSettings(settings: Pick<
  CoinJoinSettings,
  'targetRounds' | 'targetAmountDuffs' | 'parallelSessions' | 'denominationGoal' | 'denominationCap'
>): void {
  const checkInt = (field: string, value: number, min: number, max: number): void => {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`${field} must be an integer between ${min} and ${max}`)
    }
  }
  checkInt('parallelSessions', settings.parallelSessions, COINJOIN_MIN_SESSIONS, COINJOIN_MAX_SESSIONS)
  checkInt('targetRounds', settings.targetRounds, COINJOIN_MIN_ROUNDS, COINJOIN_MAX_ROUNDS)
  checkInt('denominationCap', settings.denominationCap, COINJOIN_MIN_DENOMS, COINJOIN_MAX_DENOMS)
  checkInt('denominationGoal', settings.denominationGoal, COINJOIN_MIN_DENOMS, settings.denominationCap)

  const minDuffs = BigInt(COINJOIN_MIN_AMOUNT_DASH) * DUFFS_PER_DASH
  const maxDuffs = BigInt(COINJOIN_MAX_AMOUNT_DASH) * DUFFS_PER_DASH
  if (settings.targetAmountDuffs < minDuffs || settings.targetAmountDuffs > maxDuffs) {
    throw new Error(`targetAmountDuffs must be between ${COINJOIN_MIN_AMOUNT_DASH} and ${COINJOIN_MAX_AMOUNT_DASH} DASH`)
  }
}

// Mixed-only spends never create a change output: any excess above target +
// base fee becomes miner fee so unmixed change cannot link back to mixed coins.
export function selectMixedCoins(
  utxos: readonly MixedUtxo[],
  targetDuffs: bigint,
  feeForInputs: (inputCount: number) => bigint,
): MixedCoinSelectionResult {
  if (targetDuffs <= 0n) {
    throw new Error('Send amount must be greater than zero')
  }

  const eligible = utxos
    .filter(utxo => !utxo.isLocked && !utxo.isCollateral && utxo.rounds > 0)
    .sort((a, b) => {
      if (a.isFullyMixed !== b.isFullyMixed) return a.isFullyMixed ? -1 : 1
      if (a.rounds !== b.rounds) return b.rounds - a.rounds
      return a.satoshis < b.satoshis ? 1 : a.satoshis > b.satoshis ? -1 : 0
    })

  const selected: MixedUtxo[] = []
  let inputTotalDuffs = 0n

  for (const utxo of eligible) {
    selected.push(utxo)
    inputTotalDuffs += utxo.satoshis
    const baseFeeDuffs = feeForInputs(selected.length)
    const leftoverFeeDuffs = inputTotalDuffs - targetDuffs - baseFeeDuffs
    if (leftoverFeeDuffs >= 0n) {
      return {
        inputs: selected,
        inputTotalDuffs,
        baseFeeDuffs,
        leftoverFeeDuffs,
        totalFeeDuffs: baseFeeDuffs + leftoverFeeDuffs,
        privacyWarning: selected.length >= COINJOIN_MIXED_INPUT_WARNING_COUNT,
      }
    }
  }

  throw new Error('Insufficient mixed coins to cover amount and network fee')
}
