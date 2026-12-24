import type { MixedUtxoDto } from '@renderer/api/types'
import {
  COINJOIN_ESTIMATED_INPUT_FEE_DUFFS,
  COINJOIN_ESTIMATED_OUTPUT_FEE_DUFFS,
  COINJOIN_MAX_AMOUNT_DASH,
  COINJOIN_MAX_ROUNDS,
  COINJOIN_MAX_SESSIONS,
  COINJOIN_MIN_AMOUNT_DASH,
  COINJOIN_MIN_ROUNDS,
  COINJOIN_MIN_SESSIONS,
  COINJOIN_MIXED_INPUT_WARNING_COUNT,
} from '@renderer/constants/coinjoin'

export function formatCoinJoinPercent(value: number): string {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return `${clamped.toFixed(clamped === 0 || clamped === 100 ? 0 : 1)}%`
}

export function formatCoinJoinRounds(avg: number, target: number): string {
  return `${avg.toFixed(avg === Math.floor(avg) ? 0 : 1)} / ${target}`
}

export function validateCoinJoinSettingsForm(input: {
  targetRounds: number
  targetDash: number
  parallelSessions: number
}): string | null {
  if (!Number.isInteger(input.targetRounds) || input.targetRounds < COINJOIN_MIN_ROUNDS || input.targetRounds > COINJOIN_MAX_ROUNDS) {
    return `Rounds must be between ${COINJOIN_MIN_ROUNDS} and ${COINJOIN_MAX_ROUNDS}.`
  }
  if (!Number.isInteger(input.targetDash) || input.targetDash < COINJOIN_MIN_AMOUNT_DASH || input.targetDash > COINJOIN_MAX_AMOUNT_DASH) {
    return `Target amount must be between ${COINJOIN_MIN_AMOUNT_DASH.toLocaleString()} and ${COINJOIN_MAX_AMOUNT_DASH.toLocaleString()} DASH.`
  }
  if (!Number.isInteger(input.parallelSessions) || input.parallelSessions < COINJOIN_MIN_SESSIONS || input.parallelSessions > COINJOIN_MAX_SESSIONS) {
    return `Parallel sessions must be between ${COINJOIN_MIN_SESSIONS} and ${COINJOIN_MAX_SESSIONS}.`
  }
  return null
}

export function estimateMixedSweep(mixedUtxos: readonly MixedUtxoDto[]): {
  count: number
  totalDuffs: bigint
  feeDuffs: bigint
  netDuffs: bigint
  privacyWarning: boolean
} {
  const eligible = mixedUtxos.filter(u => !u.isLocked && !u.isCollateral && u.rounds > 0)
  const totalDuffs = eligible.reduce((sum, u) => sum + u.satoshis, 0n)
  const feeDuffs = eligible.length > 0
    ? BigInt(eligible.length) * COINJOIN_ESTIMATED_INPUT_FEE_DUFFS + COINJOIN_ESTIMATED_OUTPUT_FEE_DUFFS
    : 0n
  const netDuffs = totalDuffs > feeDuffs ? totalDuffs - feeDuffs : 0n
  return {
    count: eligible.length,
    totalDuffs,
    feeDuffs,
    netDuffs,
    privacyWarning: eligible.length >= COINJOIN_MIXED_INPUT_WARNING_COUNT,
  }
}

export function hasMixedInputPrivacyWarning(inputCount: number): boolean {
  return inputCount >= COINJOIN_MIXED_INPUT_WARNING_COUNT
}
