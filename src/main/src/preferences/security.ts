import { z } from 'zod'
import {
  DEFAULT_AUTO_LOCK_MINUTES,
  DEFAULT_HIDE_BALANCES_ON_LAUNCH,
  DEFAULT_LOCK_ON_SLEEP,
  DEFAULT_QUICK_UNLOCK_MODE,
  DEFAULT_SPENDING_LIMIT_DUFFS,
  MAX_SPENDING_LIMIT_DUFFS,
  QUICK_UNLOCK_MODES,
} from '../constants/security'
import type { AutoLockMinutes, QuickUnlockMode } from '../types/Security'

export const AutoLockMinutesSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(5),
  z.literal(15),
  z.literal(30),
  z.literal(60),
])

export const QuickUnlockModeSchema = z.enum(QUICK_UNLOCK_MODES)

export const SecurityPreferencesSchema = z.object({
  autoLockMinutes: AutoLockMinutesSchema.default(DEFAULT_AUTO_LOCK_MINUTES),
  lockOnSleep: z.boolean().default(DEFAULT_LOCK_ON_SLEEP),
  spendingLimitDuffs: z
    .number()
    .int()
    .min(0)
    .max(MAX_SPENDING_LIMIT_DUFFS)
    .default(DEFAULT_SPENDING_LIMIT_DUFFS),
  quickUnlockMode: QuickUnlockModeSchema.default(DEFAULT_QUICK_UNLOCK_MODE),
  hideBalancesOnLaunch: z.boolean().default(DEFAULT_HIDE_BALANCES_ON_LAUNCH),
})

export type SecurityPreferencesJSON = z.infer<typeof SecurityPreferencesSchema>

export class SecurityPreferences {
  autoLockMinutes: AutoLockMinutes
  lockOnSleep: boolean
  spendingLimitDuffs: number
  quickUnlockMode: QuickUnlockMode
  hideBalancesOnLaunch: boolean

  constructor(
    autoLockMinutes: AutoLockMinutes,
    lockOnSleep: boolean,
    spendingLimitDuffs: number,
    quickUnlockMode: QuickUnlockMode,
    hideBalancesOnLaunch: boolean,
  ) {
    this.autoLockMinutes = autoLockMinutes
    this.lockOnSleep = lockOnSleep
    this.spendingLimitDuffs = spendingLimitDuffs
    this.quickUnlockMode = quickUnlockMode
    this.hideBalancesOnLaunch = hideBalancesOnLaunch
  }

  toJSON(): SecurityPreferencesJSON {
    return {
      autoLockMinutes: this.autoLockMinutes,
      lockOnSleep: this.lockOnSleep,
      spendingLimitDuffs: this.spendingLimitDuffs,
      quickUnlockMode: this.quickUnlockMode,
      hideBalancesOnLaunch: this.hideBalancesOnLaunch,
    }
  }

  static fromObject(value: unknown): SecurityPreferences {
    const parsed = SecurityPreferencesSchema.parse(value)
    return new SecurityPreferences(
      parsed.autoLockMinutes,
      parsed.lockOnSleep,
      parsed.spendingLimitDuffs,
      parsed.quickUnlockMode,
      parsed.hideBalancesOnLaunch,
    )
  }

  static default(): SecurityPreferences {
    return new SecurityPreferences(
      DEFAULT_AUTO_LOCK_MINUTES,
      DEFAULT_LOCK_ON_SLEEP,
      DEFAULT_SPENDING_LIMIT_DUFFS,
      DEFAULT_QUICK_UNLOCK_MODE,
      DEFAULT_HIDE_BALANCES_ON_LAUNCH,
    )
  }
}
