import fs from "fs/promises";
import {z} from 'zod'
import {DISPLAY_UNITS, SUPPORTED_LANGUAGES, UPDATE_CHANNELS} from '../constants/app'
import {GeneralPreferences, GeneralPreferencesJSON, GeneralPreferencesSchema} from "./general";
import type {SupportedLanguage} from '../types/Updates'
import {NetworkPreferences, NetworkPreferencesSchema, renameLegacyPeerFields} from "./network";
import {SecurityPreferences, SecurityPreferencesSchema} from "./security";
import {BackupPreferences, BackupPreferencesSchema} from "./backup";
import {GiftCardPreferences, GiftCardPreferencesSchema} from "./giftCards";
import {WalletConnectPreferences, WalletConnectPreferencesSchema} from "./walletConnect";
import {describePreferenceChanges} from '../utils/preferenceChanges'
import {Logger} from '../utils/logger'

const log = new Logger('preferences')

export const PreferencesSchema = z.object({
  general: GeneralPreferencesSchema,
  network: NetworkPreferencesSchema,
  security: SecurityPreferencesSchema.default(() => SecurityPreferences.default().toJSON()),
  backup: BackupPreferencesSchema.optional(),
  giftCards: GiftCardPreferencesSchema.optional(),
  walletConnect: WalletConnectPreferencesSchema.optional(),
})

export type PreferencesJSON = z.infer<typeof PreferencesSchema> & { version: number }

export class Preferences {
  static readonly CURRENT_VERSION = 15

  // =====================================================
  // ANY CHANGES IN PREFERENCES REQUIRE BUMP VERSION ABOVE
  // =====================================================
  general!: GeneralPreferences

  network!: NetworkPreferences

  security!: SecurityPreferences
  backup!: BackupPreferences
  giftCards!: GiftCardPreferences
  walletConnect!: WalletConnectPreferences

  private path: string | null = null

  version!: number

  private constructor() {/**/}

  static async init(path?: string): Promise<Preferences> {
    if (path == null) {
      log.warn('path not set — preferences live in RAM only')
      return Preferences.default()
    }

    let fileExists: boolean
    try {
      // check if file exist and we can read it (permissions)
      await fs.access(path)
      fileExists = true
    } catch {
      fileExists = false
    }

    let preferences: Preferences

    if (!fileExists) {
      log.info('no preferences file — creating one')
      preferences = await Preferences.createAndWrite(path)
    } else {
      preferences = await Preferences.readFromFile(path)
    }

    preferences.path = path

    return preferences
  }

  private static async readFromFile(path: string): Promise<Preferences> {
    let rawConfig: Record<string, unknown>
    try {
      const content = await fs.readFile(path, 'utf-8')
      rawConfig = JSON.parse(content)
    } catch (err) {
      // TODO: We need to throw this error to frontend
      log.error('unreadable preferences file, backing it up and recreating with defaults:', err)

      const corruptedPath = `${path}.error-${Date.now()}`
      await fs.rename(path, corruptedPath)

      return Preferences.createAndWrite(path)
    }

    const preferences = Preferences.migrate(rawConfig)

    // Needed for app updates that change preferences fields.
    if (preferences.version !== (rawConfig.version ?? 0)) {
      log.info(`migrated from v${rawConfig.version ?? 0} to v${preferences.version}`)
      await fs.writeFile(path, JSON.stringify(preferences))
    }

    return preferences
  }

  // Missing fields fall back to defaults, so a prefs.json written by an older
  // app version migrates without special-casing each added field.
  private static migrate(raw: Record<string, unknown>): Preferences {
    const defaults = Preferences.default()
    const rawGeneral = (raw.general ?? {}) as Partial<GeneralPreferencesJSON>

    const rawMultiplier = rawGeneral.platformFeeMultiplier
    // Merged over the defaults; an operation no longer priced is dropped, as the
    // schema refuses an unknown key and every later save would fail.
    const platformFeeMultiplier = typeof rawMultiplier === 'object' && rawMultiplier !== null
      ? {
        ...defaults.general.platformFeeMultiplier,
        ...Object.fromEntries(Object.entries(rawMultiplier).filter(([operation]) => operation in defaults.general.platformFeeMultiplier)),
      }
      : defaults.general.platformFeeMultiplier

    const instance = new Preferences()
    instance.version = Preferences.CURRENT_VERSION
    const validLanguage: SupportedLanguage = (SUPPORTED_LANGUAGES as readonly string[]).includes(rawGeneral.language ?? '')
      ? (rawGeneral.language as SupportedLanguage)
      : defaults.general.language
    const validDisplayUnit = (DISPLAY_UNITS as readonly string[]).includes(rawGeneral.displayUnit ?? '')
      ? rawGeneral.displayUnit!
      : defaults.general.displayUnit
    const validUpdateChannel = (UPDATE_CHANNELS as readonly string[]).includes(rawGeneral.updateChannel ?? '')
      ? rawGeneral.updateChannel!
      : defaults.general.updateChannel
    instance.general = new GeneralPreferences(
      validLanguage,
      rawGeneral.currency ?? defaults.general.currency,
      rawGeneral.connectionType ?? defaults.general.connectionType,
      platformFeeMultiplier,
      rawGeneral.coreFeeMultiplier ?? defaults.general.coreFeeMultiplier,
      rawGeneral.logLevel ?? defaults.general.logLevel,
      rawGeneral.collectMetrics ?? defaults.general.collectMetrics,
      validDisplayUnit,
      typeof rawGeneral.updateCheckEnabled === 'boolean' ? rawGeneral.updateCheckEnabled : defaults.general.updateCheckEnabled,
      validUpdateChannel,
    )

    // Hand-edited far more often than the rest of the file, so a malformed
    // section falls back to dynamic defaults instead of wedging startup.
    const rawNetwork = NetworkPreferencesSchema.safeParse(renameLegacyPeerFields(raw.network))
    if (raw.network != null && !rawNetwork.success) {
      log.error('invalid network preferences, ignoring:', rawNetwork.error.issues.map(i => i.message).join(', '))
    }
    instance.network = rawNetwork.success
      ? NetworkPreferences.fromObject(rawNetwork.data)
      : defaults.network

    const rawSecurity = SecurityPreferencesSchema.safeParse(raw.security)
    if (raw.security != null && !rawSecurity.success) {
      log.error('invalid security preferences, falling back to defaults:', rawSecurity.error.issues.map(i => i.message).join(', '))
    }
    instance.security = rawSecurity.success
      ? SecurityPreferences.fromObject(rawSecurity.data)
      : defaults.security

    const rawBackup = BackupPreferencesSchema.safeParse(raw.backup)
    instance.backup = rawBackup.success
      ? BackupPreferences.fromObject(rawBackup.data)
      : defaults.backup

    const rawGiftCards = GiftCardPreferencesSchema.safeParse(raw.giftCards)
    instance.giftCards = rawGiftCards.success
      ? GiftCardPreferences.fromObject(rawGiftCards.data)
      : defaults.giftCards

    const rawWalletConnect = WalletConnectPreferencesSchema.safeParse(raw.walletConnect)
    instance.walletConnect = rawWalletConnect.success
      ? WalletConnectPreferences.fromObject(rawWalletConnect.data)
      : defaults.walletConnect

    return instance
  }

  private static async createAndWrite(path: string): Promise<Preferences> {
    const preferences = Preferences.default()

    await fs.writeFile(path, JSON.stringify(preferences))

    return preferences
  }

  toJSON(): PreferencesJSON {
    return {
      version: this.version,
      general: this.general.toJSON(),
      network: this.network.toJSON(),
      security: this.security.toJSON(),
      backup: this.backup.toJSON(),
      giftCards: this.giftCards.toJSON(),
      walletConnect: this.walletConnect.toJSON(),
    }
  }

  /**
   * Update preferences instance with passed values and save on disk.
   * @param value
   */
  async apply(value: unknown): Promise<void> {
    const parsed = PreferencesSchema.safeParse(value)

    // A ZodError crossing IPC arrives as its class name only, so the issues are
    // flattened into the message here.
    if (!parsed.success) {
      throw new Error(parsed.error.issues.map(issue => issue.message).join(', '))
    }

    const changes = describePreferenceChanges(
      {general: this.general, network: this.network, security: this.security, backup: this.backup, walletConnect: this.walletConnect},
      {
        ...parsed.data,
        backup: parsed.data.backup ?? this.backup.toJSON(),
        walletConnect: parsed.data.walletConnect ?? this.walletConnect.toJSON(),
      },
    )

    this.general = GeneralPreferences.fromObject(parsed.data.general)
    this.network = NetworkPreferences.fromObject(parsed.data.network)
    this.security = SecurityPreferences.fromObject(parsed.data.security)
    if (parsed.data.backup !== undefined) {
      this.backup = BackupPreferences.fromObject(parsed.data.backup)
    }
    if (parsed.data.giftCards !== undefined) {
      this.giftCards = GiftCardPreferences.fromObject(parsed.data.giftCards)
    }
    if (parsed.data.walletConnect !== undefined) {
      this.walletConnect = WalletConnectPreferences.fromObject(parsed.data.walletConnect)
    }

    if (changes.length > 0) log.info(`changed — ${changes.join('; ')}`)

    await this.update()
  }

  /**
   * Save preferencess to selected folder
   */
  async update(): Promise<void> {
    if (this.path != null) {
      await fs.writeFile(this.path, JSON.stringify(this))
    }
  }

  static default(): Preferences {
    const instance = new Preferences()

    instance.version = Preferences.CURRENT_VERSION
    instance.general = GeneralPreferences.default()
    instance.network = NetworkPreferences.default()
    instance.security = SecurityPreferences.default()
    instance.backup = BackupPreferences.default()
    instance.giftCards = GiftCardPreferences.default()
    instance.walletConnect = WalletConnectPreferences.default()

    return instance
  }

  // Same fallback as the on-disk path, so callers can pass partial shapes.
  static fromObject(value: unknown): Preferences {
    return Preferences.migrate((value ?? {}) as Record<string, unknown>)
  }
}
