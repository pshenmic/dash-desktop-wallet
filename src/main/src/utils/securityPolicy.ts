import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'
import {
  AUTO_LOCK_MINUTES_OPTIONS,
  CLOCK_BACK_TOLERANCE_MS,
  MAX_SPENDING_LIMIT_DUFFS,
  PIN_DIGEST,
  PIN_FIRST_LOCKOUT_SECS,
  PIN_KEY_LENGTH,
  PIN_LENGTH,
  PIN_MAX_ATTEMPTS,
  PIN_PBKDF2_ITERATIONS,
  PIN_SALT_LENGTH,
  PIN_SECOND_LOCKOUT_SECS,
  PIN_WIPE_ATTEMPT,
} from '../constants/security'
import type {
  AutoLockMinutes,
  PinLockoutState,
  SessionSpendAuthorization,
  SessionSpendPurpose,
} from '../types/Security'

const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`)

export function isValidAutoLockMinutes(value: number): value is AutoLockMinutes {
  return (AUTO_LOCK_MINUTES_OPTIONS as readonly number[]).includes(value)
}

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin)
}

export function sanitizeSpendingLimitDuffs(value: bigint): bigint {
  if (value <= 0n) return 0n
  const max = BigInt(MAX_SPENDING_LIMIT_DUFFS)
  return value > max ? max : value
}

export function computeRemainingAutoLockMs(
  lastActivityMs: number,
  nowMs: number,
  autoLockMinutes: AutoLockMinutes,
  clockBackToleranceMs: number = CLOCK_BACK_TOLERANCE_MS,
): number | null {
  if (autoLockMinutes <= 0) return null
  // Treat a clock jumping backwards past tolerance as expired so it cannot keep a session open.
  if (nowMs < lastActivityMs - clockBackToleranceMs) return 0
  return Math.max(0, lastActivityMs + autoLockMinutes * 60_000 - nowMs)
}

export function isAutoLockExpired(
  lastActivityMs: number,
  nowMs: number,
  autoLockMinutes: AutoLockMinutes,
  clockBackToleranceMs: number = CLOCK_BACK_TOLERANCE_MS,
): boolean {
  const remaining = computeRemainingAutoLockMs(lastActivityMs, nowMs, autoLockMinutes, clockBackToleranceMs)
  return remaining !== null && remaining <= 0
}

export function evaluateSessionSpend(params: {
  hasSession: boolean
  limitDuffs: bigint
  spentDuffs: bigint
  amountDuffs: bigint
  purpose?: SessionSpendPurpose
}): SessionSpendAuthorization {
  const limitDuffs = sanitizeSpendingLimitDuffs(params.limitDuffs)
  const sessionSpentDuffs = params.spentDuffs > 0n ? params.spentDuffs : 0n
  const remainingDuffs = limitDuffs > sessionSpentDuffs ? limitDuffs - sessionSpentDuffs : 0n
  const purpose = params.purpose ?? 'spend'

  if (purpose === 'secretReveal') {
    return {
      authorized: false,
      requirePassword: true,
      remainingDuffs,
      sessionSpentDuffs,
      limitDuffs,
      reason: 'secretRevealAlwaysRequiresPassword',
    }
  }

  if (limitDuffs <= 0n) {
    return {
      authorized: false,
      requirePassword: true,
      remainingDuffs: 0n,
      sessionSpentDuffs,
      limitDuffs: 0n,
      reason: 'limitDisabled',
    }
  }

  if (!params.hasSession) {
    return {
      authorized: false,
      requirePassword: true,
      remainingDuffs,
      sessionSpentDuffs,
      limitDuffs,
      reason: 'noSession',
    }
  }

  if (params.amountDuffs < 0n || sessionSpentDuffs + params.amountDuffs > limitDuffs) {
    return {
      authorized: false,
      requirePassword: true,
      remainingDuffs,
      sessionSpentDuffs,
      limitDuffs,
      reason: 'limitExceeded',
    }
  }

  return {
    authorized: true,
    requirePassword: false,
    remainingDuffs: limitDuffs - (sessionSpentDuffs + params.amountDuffs),
    sessionSpentDuffs,
    limitDuffs,
    reason: 'authorized',
  }
}

export function computePinLockout(failures: number): PinLockoutState {
  const safeFailures = Math.max(0, Math.floor(failures))
  if (safeFailures >= PIN_WIPE_ATTEMPT) {
    return { waitSecs: 0, shouldWipe: true, attemptsUntilLockout: 0 }
  }
  if (safeFailures === PIN_MAX_ATTEMPTS + 1) {
    return { waitSecs: PIN_SECOND_LOCKOUT_SECS, shouldWipe: false, attemptsUntilLockout: 0 }
  }
  if (safeFailures === PIN_MAX_ATTEMPTS) {
    return { waitSecs: PIN_FIRST_LOCKOUT_SECS, shouldWipe: false, attemptsUntilLockout: 0 }
  }
  return {
    waitSecs: 0,
    shouldWipe: false,
    attemptsUntilLockout: Math.max(0, PIN_MAX_ATTEMPTS - safeFailures),
  }
}

export function pinLockoutRemainingSecs(lockedUntilMs: number | null, nowMs: number): number {
  if (lockedUntilMs == null || lockedUntilMs <= nowMs) return 0
  return Math.ceil((lockedUntilMs - nowMs) / 1000)
}

export function hashPin(
  pin: string,
  salt: Buffer = randomBytes(PIN_SALT_LENGTH),
  iterations: number = PIN_PBKDF2_ITERATIONS,
): { hash: string; salt: string; iterations: number } {
  const derived = pbkdf2Sync(pin, salt, iterations, PIN_KEY_LENGTH, PIN_DIGEST)
  return {
    hash: derived.toString('hex'),
    salt: salt.toString('hex'),
    iterations,
  }
}

export function verifyPinHash(
  pin: string,
  record: { hash: string; salt: string; iterations: number },
): boolean {
  if (!record.hash || !record.salt || record.iterations <= 0) return false
  try {
    const salt = Buffer.from(record.salt, 'hex')
    const expected = Buffer.from(record.hash, 'hex')
    if (salt.length === 0 || expected.length !== PIN_KEY_LENGTH) return false
    const actual = pbkdf2Sync(pin, salt, record.iterations, PIN_KEY_LENGTH, PIN_DIGEST)
    if (actual.length !== expected.length) return false
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
