import {z} from 'zod'
import {DISPLAY_UNITS, SUPPORTED_CURRENCIES, SUPPORTED_LANGUAGES, UPDATE_CHANNELS} from '../constants/app'
import {DEFAULT_LOG_LEVEL, LOG_LEVELS} from '../constants/logging'
import {MAX_FEE_MULTIPLIER, MIN_FEE_MULTIPLIER, TRANSITION_FEE_OPERATIONS} from '../constants/credits'
import {DEFAULT_PLATFORM_FEE_MULTIPLIER} from '../constants/fee/platform'
import {DEFAULT_CORE_FEE_MULTIPLIER} from '../constants/fee/core'
import {LogLevel} from '../types/Log'
import type {DisplayUnit, SupportedLanguage, UpdateChannel} from '../types/Updates'

export const ConnectionTypeSchema = z.enum(['p2p', 'rpc'])
export type ConnectionType = z.infer<typeof ConnectionTypeSchema>

export const DisplayUnitSchema = z.enum(DISPLAY_UNITS)
export const UpdateChannelSchema = z.enum(UPDATE_CHANNELS)

export const LogLevelSchema = z.enum(LOG_LEVELS as [LogLevel, ...LogLevel[]])

// z.number() already rejects NaN and the infinities; multipleOf(1) keeps the
// value whole and the range is what the wallet can honour.
const FeeMultiplierSchema = z
  .number()
  .min(MIN_FEE_MULTIPLIER)
  .max(MAX_FEE_MULTIPLIER)
  .multipleOf(1)

const PlatformFeeMultiplierSchema = z
  .record(z.enum(TRANSITION_FEE_OPERATIONS), FeeMultiplierSchema)
  .default(DEFAULT_PLATFORM_FEE_MULTIPLIER)

export const GeneralPreferencesSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  currency: z.enum(SUPPORTED_CURRENCIES),
  connectionType: ConnectionTypeSchema,
  platformFeeMultiplier: PlatformFeeMultiplierSchema,
  coreFeeMultiplier: FeeMultiplierSchema,
  logLevel: LogLevelSchema,
  collectMetrics: z.boolean(),
  displayUnit: DisplayUnitSchema.default('DASH'),
  updateCheckEnabled: z.boolean().default(false),
  updateChannel: UpdateChannelSchema.default('stable'),
})

export type GeneralPreferencesJSON = z.infer<typeof GeneralPreferencesSchema>
export type PlatformFeeMultiplier = GeneralPreferencesJSON['platformFeeMultiplier']

export class GeneralPreferences {
  language: SupportedLanguage
  currency: string
  connectionType: ConnectionType
  platformFeeMultiplier: PlatformFeeMultiplier
  coreFeeMultiplier: number
  logLevel: LogLevel
  collectMetrics: boolean
  displayUnit: DisplayUnit
  updateCheckEnabled: boolean
  updateChannel: UpdateChannel

  constructor(
    language: SupportedLanguage,
    currency: string,
    connectionType: ConnectionType,
    platformFeeMultiplier: PlatformFeeMultiplier,
    coreFeeMultiplier: number,
    logLevel: LogLevel,
    collectMetrics: boolean,
    displayUnit: DisplayUnit = 'DASH',
    updateCheckEnabled: boolean = false,
    updateChannel: UpdateChannel = 'stable',
  ) {
    this.language = language
    this.currency = currency
    this.connectionType = connectionType
    this.platformFeeMultiplier = platformFeeMultiplier
    this.coreFeeMultiplier = coreFeeMultiplier
    this.logLevel = logLevel
    this.collectMetrics = collectMetrics
    this.displayUnit = displayUnit
    this.updateCheckEnabled = updateCheckEnabled
    this.updateChannel = updateChannel
  }

  toJSON(): GeneralPreferencesJSON {
    return {
      language: this.language,
      currency: this.currency,
      connectionType: this.connectionType,
      platformFeeMultiplier: this.platformFeeMultiplier,
      coreFeeMultiplier: this.coreFeeMultiplier,
      logLevel: this.logLevel,
      collectMetrics: this.collectMetrics,
      displayUnit: this.displayUnit,
      updateCheckEnabled: this.updateCheckEnabled,
      updateChannel: this.updateChannel,
    }
  }

  static fromObject(value: unknown): GeneralPreferences {
    const parsed = GeneralPreferencesSchema.parse(value)
    return new GeneralPreferences(
      parsed.language,
      parsed.currency,
      parsed.connectionType,
      parsed.platformFeeMultiplier,
      parsed.coreFeeMultiplier,
      parsed.logLevel,
      parsed.collectMetrics,
      parsed.displayUnit,
      parsed.updateCheckEnabled,
      parsed.updateChannel,
    )
  }

  static default(): GeneralPreferences {
    return new GeneralPreferences(
      'en',
      'usd',
      'rpc',
      DEFAULT_PLATFORM_FEE_MULTIPLIER,
      DEFAULT_CORE_FEE_MULTIPLIER,
      DEFAULT_LOG_LEVEL,
      false,
      'DASH',
      false,
      'stable',
    )
  }
}
