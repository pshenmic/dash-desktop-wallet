import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { safeStorage, systemPreferences } from 'electron'
import { QUICK_UNLOCK_FILENAME } from '../../constants/security'
import type { Preferences } from '../../preferences'
import type {
  EnrollQuickUnlockParams,
  OsAuthAdapter,
  OsAuthStatus,
  QuickAuthResult,
  QuickUnlockStore,
  SecuritySettings,
  SecuritySettingsUpdate,
  SessionSpendAuthorization,
  SessionSpendPurpose,
  SystemPowerLockReason,
  UnlockSession,
  UnlockWithQuickAuthParams,
  WalletQuickUnlockEntry,
} from '../../types/Security'
import { dataPath } from '../../utils/dataPath'
import { Logger } from '../../utils/logger'
import {
  computePinLockout,
  evaluateSessionSpend,
  hashPin,
  isValidAutoLockMinutes,
  isValidPin,
  pinLockoutRemainingSecs,
  sanitizeSpendingLimitDuffs,
  verifyPinHash,
} from '../../utils/securityPolicy'
import type { WalletCredentialsService } from '../wallet/WalletCredentialsService'

const log = new Logger('security')

function createDefaultOsAuthAdapter(): OsAuthAdapter {
  return {
    getStatus(): OsAuthStatus {
      let encryptionAvailable = false
      try {
        encryptionAvailable = safeStorage.isEncryptionAvailable()
      } catch {
        encryptionAvailable = false
      }
      if (!encryptionAvailable) {
        return { available: false, provider: null }
      }
      if (process.platform === 'darwin') {
        try {
          if (systemPreferences.canPromptTouchID()) {
            return { available: true, provider: 'Touch ID' }
          }
        } catch {
          return { available: false, provider: null }
        }
        return { available: false, provider: null }
      }
      if (process.platform === 'win32') {
        return { available: true, provider: 'Windows Hello' }
      }
      return { available: false, provider: null }
    },
    isEncryptionAvailable(): boolean {
      try {
        return safeStorage.isEncryptionAvailable()
      } catch {
        return false
      }
    },
    encryptString(plaintext: string): string {
      return safeStorage.encryptString(plaintext).toString('base64')
    },
    decryptString(ciphertextBase64: string): string {
      return safeStorage.decryptString(Buffer.from(ciphertextBase64, 'base64'))
    },
    async promptUser(reason: string): Promise<{ ok: boolean; error?: string }> {
      if (process.platform === 'darwin') {
        try {
          await systemPreferences.promptTouchID(reason)
          return { ok: true }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Touch ID verification failed' }
        }
      }
      if (process.platform === 'win32') {
        return { ok: true }
      }
      return { ok: false, error: 'OS biometric quick unlock is not available on this platform.' }
    },
  }
}

export class SecurityService {
  private readonly preferences: Preferences
  private readonly walletCredentialsService: WalletCredentialsService
  private readonly storePath: string
  private readonly osAuth: OsAuthAdapter
  private readonly now: () => number
  private readonly sessions = new Map<string, UnlockSession>()
  private store: QuickUnlockStore | null = null
  onSystemLock?: (reason: SystemPowerLockReason) => void

  constructor(
    preferences: Preferences,
    walletCredentialsService: WalletCredentialsService,
    options?: {
      storePath?: string
      osAuth?: OsAuthAdapter
      now?: () => number
    },
  ) {
    this.preferences = preferences
    this.walletCredentialsService = walletCredentialsService
    this.storePath = options?.storePath ?? dataPath(QUICK_UNLOCK_FILENAME)
    this.osAuth = options?.osAuth ?? createDefaultOsAuthAdapter()
    this.now = options?.now ?? (() => Date.now())
  }

  private async loadStore(): Promise<QuickUnlockStore> {
    if (this.store != null) return this.store
    try {
      const content = await readFile(this.storePath, 'utf-8')
      const parsed = JSON.parse(content) as Partial<QuickUnlockStore>
      if (parsed && parsed.version === 1 && parsed.wallets && typeof parsed.wallets === 'object') {
        this.store = { version: 1, wallets: parsed.wallets }
        return this.store
      }
    } catch {
      // Missing or unreadable quick-unlock store starts empty; user falls back to master password.
    }
    this.store = { version: 1, wallets: {} }
    return this.store
  }

  private async saveStore(store: QuickUnlockStore): Promise<void> {
    this.store = store
    await mkdir(dirname(this.storePath), { recursive: true })
    const tmpPath = `${this.storePath}.tmp`
    await writeFile(tmpPath, JSON.stringify(store), { encoding: 'utf-8', mode: 0o600 })
    await rename(tmpPath, this.storePath)
  }

  private getEntry(store: QuickUnlockStore, walletId?: string | null): WalletQuickUnlockEntry | null {
    if (!walletId) return null
    return store.wallets[walletId] ?? null
  }

  openSession(walletId: string): void {
    if (!walletId) return
    this.sessions.set(walletId, {
      walletId,
      unlockedAtMs: this.now(),
      spentDuffs: 0n,
    })
  }

  clearUnlockSession(walletId?: string | null): void {
    if (walletId) {
      this.sessions.delete(walletId)
    } else {
      this.sessions.clear()
    }
  }

  handleSystemPowerEvent(reason: SystemPowerLockReason): void {
    if (!this.preferences.security.lockOnSleep) return
    this.sessions.clear()
    log.info(`cleared unlock sessions due to system ${reason}`)
    this.onSystemLock?.(reason)
  }

  shutdown(): void {
    this.sessions.clear()
  }

  async getSecuritySettings(walletId?: string | null): Promise<SecuritySettings> {
    const store = await this.loadStore()
    const entry = this.getEntry(store, walletId)
    const osStatus = this.osAuth.getStatus()
    const nowMs = this.now()
    const pinRecord = entry?.pin ?? null
    const pinFailedAttempts = pinRecord?.failedAttempts ?? 0
    const lockedUntilMs = pinRecord && pinRecord.lockedUntilMs != null && pinRecord.lockedUntilMs > nowMs
      ? pinRecord.lockedUntilMs
      : null
    const lockout = computePinLockout(pinFailedAttempts)
    const session = walletId ? this.sessions.get(walletId) ?? null : null

    return {
      autoLockMinutes: this.preferences.security.autoLockMinutes,
      lockOnSleep: this.preferences.security.lockOnSleep,
      spendingLimitDuffs: BigInt(this.preferences.security.spendingLimitDuffs),
      quickUnlockMode: this.preferences.security.quickUnlockMode,
      hideBalancesOnLaunch: this.preferences.security.hideBalancesOnLaunch,
      osAuthAvailable: osStatus.available,
      osAuthProvider: osStatus.provider,
      pinEnrolled: Boolean(entry?.pin),
      osEnrolled: Boolean(entry?.os),
      pinLockedUntilMs: lockedUntilMs,
      pinFailedAttempts,
      pinAttemptsUntilLockout: lockout.attemptsUntilLockout,
      sessionActive: session !== null,
      sessionSpentDuffs: session?.spentDuffs ?? 0n,
    }
  }

  async setSecuritySettings(
    update: SecuritySettingsUpdate,
    walletId?: string | null,
  ): Promise<SecuritySettings> {
    const current = this.preferences.security.toJSON()
    const nextAutoLock = update.autoLockMinutes ?? current.autoLockMinutes
    if (!isValidAutoLockMinutes(nextAutoLock)) {
      throw new Error(`Invalid auto-lock interval: ${String(nextAutoLock)}`)
    }
    const nextLimit = update.spendingLimitDuffs !== undefined
      ? Number(sanitizeSpendingLimitDuffs(update.spendingLimitDuffs))
      : current.spendingLimitDuffs

    await this.preferences.apply({
      ...this.preferences.toJSON(),
      security: {
        autoLockMinutes: nextAutoLock,
        lockOnSleep: update.lockOnSleep ?? current.lockOnSleep,
        spendingLimitDuffs: nextLimit,
        quickUnlockMode: update.quickUnlockMode ?? current.quickUnlockMode,
        hideBalancesOnLaunch: update.hideBalancesOnLaunch ?? current.hideBalancesOnLaunch,
      },
    })

    return this.getSecuritySettings(walletId)
  }

  async enrollQuickUnlock(params: EnrollQuickUnlockParams): Promise<QuickAuthResult> {
    if (!params.walletId || !params.password) {
      return { ok: false, error: 'Wallet and master password are required.' }
    }

    const passwordValid = await this.walletCredentialsService.verifyWalletPassword(
      params.walletId,
      params.password,
    )
    if (!passwordValid) {
      return { ok: false, error: 'Invalid master password.' }
    }

    const store = await this.loadStore()
    const entry: WalletQuickUnlockEntry = { ...(store.wallets[params.walletId] ?? {}) }

    if (params.mode === 'pin') {
      if (!isValidPin(params.pin)) {
        return { ok: false, error: 'PIN must be exactly 6 digits.' }
      }
      const hashed = hashPin(params.pin)
      entry.pin = {
        ...hashed,
        failedAttempts: 0,
        lockedUntilMs: null,
      }
      store.wallets[params.walletId] = entry
      await this.saveStore(store)
      await this.setSecuritySettings({ quickUnlockMode: 'pin' }, params.walletId)
      this.openSession(params.walletId)
      return { ok: true }
    }

    const osStatus = this.osAuth.getStatus()
    if (!osStatus.available || !this.osAuth.isEncryptionAvailable()) {
      return { ok: false, error: 'OS quick unlock is unavailable on this device.' }
    }
    const prompt = await this.osAuth.promptUser('Enable quick unlock for Dash Desktop Wallet')
    if (!prompt.ok) {
      return { ok: false, error: prompt.error ?? 'OS verification was cancelled.' }
    }
    const proof = JSON.stringify({
      walletId: params.walletId,
      nonce: randomBytes(32).toString('hex'),
      issuedAtMs: this.now(),
    })
    entry.os = {
      encryptedProof: this.osAuth.encryptString(proof),
      enrolledAtMs: this.now(),
    }
    store.wallets[params.walletId] = entry
    await this.saveStore(store)
    await this.setSecuritySettings({ quickUnlockMode: 'os' }, params.walletId)
    this.openSession(params.walletId)
    return { ok: true }
  }

  async disableQuickUnlock(walletId?: string | null, mode?: 'os' | 'pin'): Promise<SecuritySettings> {
    const store = await this.loadStore()
    if (walletId && store.wallets[walletId]) {
      if (mode === 'pin') {
        delete store.wallets[walletId].pin
      } else if (mode === 'os') {
        delete store.wallets[walletId].os
      } else {
        delete store.wallets[walletId]
      }
      if (!store.wallets[walletId]?.pin && !store.wallets[walletId]?.os) {
        delete store.wallets[walletId]
      }
    } else if (!walletId) {
      store.wallets = {}
    }

    await this.saveStore(store)

    const currentMode = this.preferences.security.quickUnlockMode
    const entry = this.getEntry(store, walletId)
    let nextMode = currentMode
    if (mode === 'pin' && currentMode === 'pin') {
      nextMode = entry?.os ? 'os' : 'none'
    } else if (mode === 'os' && currentMode === 'os') {
      nextMode = entry?.pin ? 'pin' : 'none'
    } else if (!mode) {
      nextMode = 'none'
    }

    if (nextMode !== currentMode) {
      await this.setSecuritySettings({ quickUnlockMode: nextMode }, walletId)
    }

    return this.getSecuritySettings(walletId)
  }

  async unlockWithQuickAuth(params: UnlockWithQuickAuthParams): Promise<QuickAuthResult> {
    const store = await this.loadStore()
    const entry = store.wallets[params.walletId]

    if (params.mode === 'pin') {
      const pinRecord = entry?.pin
      if (!pinRecord) {
        return { ok: false, error: 'Quick Unlock PIN is not configured for this wallet.' }
      }
      if (!isValidPin(params.pin)) {
        return { ok: false, error: 'PIN must be exactly 6 digits.' }
      }

      const nowMs = this.now()
      const waitSecs = pinLockoutRemainingSecs(pinRecord.lockedUntilMs, nowMs)
      if (waitSecs > 0) {
        return {
          ok: false,
          error: `Too many failed PIN attempts. Try again in ${waitSecs}s.`,
          waitSecs,
          lockedUntilMs: pinRecord.lockedUntilMs,
          failedAttempts: pinRecord.failedAttempts,
          attemptsUntilLockout: 0,
        }
      }

      const valid = verifyPinHash(params.pin, pinRecord)
      if (valid) {
        pinRecord.failedAttempts = 0
        pinRecord.lockedUntilMs = null
        await this.saveStore(store)
        this.openSession(params.walletId)
        return { ok: true }
      }

      const nextFailures = pinRecord.failedAttempts + 1
      const lockout = computePinLockout(nextFailures)
      if (lockout.shouldWipe) {
        delete entry.pin
        if (!entry.os) {
          delete store.wallets[params.walletId]
        }
        await this.saveStore(store)
        if (this.preferences.security.quickUnlockMode === 'pin') {
          await this.setSecuritySettings({ quickUnlockMode: entry.os ? 'os' : 'none' }, params.walletId)
        }
        this.sessions.delete(params.walletId)
        return {
          ok: false,
          wiped: true,
          error: 'PIN removed after too many failed attempts. Unlock with your master password.',
          failedAttempts: nextFailures,
          attemptsUntilLockout: 0,
        }
      }

      pinRecord.failedAttempts = nextFailures
      pinRecord.lockedUntilMs = lockout.waitSecs > 0 ? nowMs + lockout.waitSecs * 1000 : null
      await this.saveStore(store)

      const message = lockout.waitSecs > 0
        ? `Wrong PIN. Locked for ${lockout.waitSecs}s.`
        : `Wrong PIN. ${lockout.attemptsUntilLockout} ${lockout.attemptsUntilLockout === 1 ? 'try' : 'tries'} left before lockout.`

      return {
        ok: false,
        error: message,
        waitSecs: lockout.waitSecs > 0 ? lockout.waitSecs : undefined,
        lockedUntilMs: pinRecord.lockedUntilMs,
        failedAttempts: nextFailures,
        attemptsUntilLockout: lockout.attemptsUntilLockout,
      }
    }

    const osRecord = entry?.os
    if (!osRecord) {
      return { ok: false, error: 'OS quick unlock is not configured for this wallet.' }
    }
    const osStatus = this.osAuth.getStatus()
    if (!osStatus.available || !this.osAuth.isEncryptionAvailable()) {
      return { ok: false, error: 'OS quick unlock is unavailable on this device.' }
    }
    const prompt = await this.osAuth.promptUser('Unlock Dash Desktop Wallet')
    if (!prompt.ok) {
      return { ok: false, error: prompt.error ?? 'OS verification was cancelled.' }
    }

    try {
      const plaintext = this.osAuth.decryptString(osRecord.encryptedProof)
      const proof = JSON.parse(plaintext) as { walletId?: string }
      if (proof.walletId !== params.walletId) {
        return { ok: false, error: 'Stored quick unlock credential does not match this wallet.' }
      }
    } catch {
      return { ok: false, error: 'Could not decrypt OS quick unlock credential. Unlock with your master password.' }
    }

    this.openSession(params.walletId)
    return { ok: true }
  }

  checkSessionSpendAuthorization(
    walletId: string,
    amountDuffs: bigint,
    purpose: SessionSpendPurpose = 'spend',
    consume: boolean = false,
  ): SessionSpendAuthorization {
    const session = this.sessions.get(walletId)
    const result = evaluateSessionSpend({
      hasSession: session != null,
      limitDuffs: BigInt(this.preferences.security.spendingLimitDuffs),
      spentDuffs: session?.spentDuffs ?? 0n,
      amountDuffs,
      purpose,
    })

    if (consume && result.authorized && session != null && amountDuffs > 0n) {
      session.spentDuffs += amountDuffs
      return {
        ...result,
        sessionSpentDuffs: session.spentDuffs,
      }
    }

    return result
  }
}
