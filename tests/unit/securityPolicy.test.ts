import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Preferences } from '../../src/main/src/preferences'
import { SecurityPreferencesSchema } from '../../src/main/src/preferences/security'
import { SecurityService } from '../../src/main/src/services/app/SecurityService'
import type { OsAuthAdapter } from '../../src/main/src/types/Security'
import {
  computePinLockout,
  computeRemainingAutoLockMs,
  evaluateSessionSpend,
  hashPin,
  isAutoLockExpired,
  isValidAutoLockMinutes,
  isValidPin,
  pinLockoutRemainingSecs,
  sanitizeSpendingLimitDuffs,
  verifyPinHash,
} from '../../src/main/src/utils/securityPolicy'

describe('securityPolicy', () => {
  it('validates auto-lock intervals and computes idle expiration with clock rollback protection', () => {
    expect(isValidAutoLockMinutes(0)).toBe(true)
    expect(isValidAutoLockMinutes(15)).toBe(true)
    expect(isValidAutoLockMinutes(60)).toBe(true)
    expect(isValidAutoLockMinutes(7)).toBe(false)

    expect(computeRemainingAutoLockMs(1000, 500_000, 0)).toBeNull()
    expect(isAutoLockExpired(1000, 500_000, 0)).toBe(false)

    const start = 1_000_000
    expect(computeRemainingAutoLockMs(start, start + 60_000, 5)).toBe(240_000)
    expect(isAutoLockExpired(start, start + 299_999, 5)).toBe(false)
    expect(isAutoLockExpired(start, start + 300_000, 5)).toBe(true)

    expect(computeRemainingAutoLockMs(start, start - 10_000, 15)).toBe(0)
    expect(isAutoLockExpired(start, start - 10_000, 15)).toBe(true)
  })

  it('enforces spending limit cap, cumulative tracking, and master password for secret reveals', () => {
    expect(sanitizeSpendingLimitDuffs(-5n)).toBe(0n)
    expect(sanitizeSpendingLimitDuffs(500_000_000n)).toBe(500_000_000n)

    expect(evaluateSessionSpend({
      hasSession: true,
      limitDuffs: 1_000_000_000n,
      spentDuffs: 0n,
      amountDuffs: 1n,
      purpose: 'secretReveal',
    })).toEqual({
      authorized: false,
      requirePassword: true,
      remainingDuffs: 1_000_000_000n,
      sessionSpentDuffs: 0n,
      limitDuffs: 1_000_000_000n,
      reason: 'secretRevealAlwaysRequiresPassword',
    })

    expect(evaluateSessionSpend({
      hasSession: true,
      limitDuffs: 0n,
      spentDuffs: 0n,
      amountDuffs: 100_000n,
    }).reason).toBe('limitDisabled')

    expect(evaluateSessionSpend({
      hasSession: false,
      limitDuffs: 1_000_000_000n,
      spentDuffs: 0n,
      amountDuffs: 100_000n,
    }).reason).toBe('noSession')

    const allowed = evaluateSessionSpend({
      hasSession: true,
      limitDuffs: 1_000_000_000n,
      spentDuffs: 400_000_000n,
      amountDuffs: 500_000_000n,
    })
    expect(allowed.authorized).toBe(true)
    expect(allowed.requirePassword).toBe(false)
    expect(allowed.remainingDuffs).toBe(100_000_000n)

    const exceeded = evaluateSessionSpend({
      hasSession: true,
      limitDuffs: 1_000_000_000n,
      spentDuffs: 600_000_000n,
      amountDuffs: 500_000_000n,
    })
    expect(exceeded.authorized).toBe(false)
    expect(exceeded.requirePassword).toBe(true)
    expect(exceeded.reason).toBe('limitExceeded')
  })

  it('validates PIN format, PBKDF2 hashing, and exponential lockout backoff', () => {
    expect(isValidPin('123456')).toBe(true)
    expect(isValidPin('000000')).toBe(true)
    expect(isValidPin('12345')).toBe(false)
    expect(isValidPin('12345a')).toBe(false)

    const record = hashPin('246810', Buffer.alloc(32, 7), 1_000)
    expect(record.hash).not.toContain('246810')
    expect(verifyPinHash('246810', record)).toBe(true)
    expect(verifyPinHash('246811', record)).toBe(false)
    expect(verifyPinHash('246810', { ...record, hash: '00'.repeat(32) })).toBe(false)

    expect(computePinLockout(1)).toEqual({ waitSecs: 0, shouldWipe: false, attemptsUntilLockout: 4 })
    expect(computePinLockout(4)).toEqual({ waitSecs: 0, shouldWipe: false, attemptsUntilLockout: 1 })
    expect(computePinLockout(5)).toEqual({ waitSecs: 30, shouldWipe: false, attemptsUntilLockout: 0 })
    expect(computePinLockout(6)).toEqual({ waitSecs: 120, shouldWipe: false, attemptsUntilLockout: 0 })
    expect(computePinLockout(7)).toEqual({ waitSecs: 0, shouldWipe: true, attemptsUntilLockout: 0 })

    expect(pinLockoutRemainingSecs(10_000, 10_000)).toBe(0)
    expect(pinLockoutRemainingSecs(12_100, 10_000)).toBe(3)
  })

  it('round-trips security preferences and migrates older preferences files', () => {
    const parsed = SecurityPreferencesSchema.parse({
      autoLockMinutes: 30,
      lockOnSleep: false,
      spendingLimitDuffs: 250_000_000,
      quickUnlockMode: 'pin',
      hideBalancesOnLaunch: true,
    })
    expect(parsed.autoLockMinutes).toBe(30)
    expect(parsed.lockOnSleep).toBe(false)
    expect(parsed.spendingLimitDuffs).toBe(250_000_000)
    expect(parsed.quickUnlockMode).toBe('pin')
    expect(parsed.hideBalancesOnLaunch).toBe(true)

    const migrated = Preferences.fromObject({
      version: 11,
      general: { language: 'en', currency: 'usd', connectionType: 'rpc' },
    })
    expect(migrated.version).toBe(Preferences.CURRENT_VERSION)
    expect(migrated.security.toJSON()).toEqual({
      autoLockMinutes: 15,
      lockOnSleep: true,
      spendingLimitDuffs: 0,
      quickUnlockMode: 'none',
      hideBalancesOnLaunch: false,
    })
  })
})

describe('SecurityService', () => {
  const dirs: string[] = []

  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  })

  const setup = async (options?: { osAvailable?: boolean }) => {
    const dir = await mkdtemp(join(tmpdir(), 'dash-security-test-'))
    dirs.push(dir)
    const storePath = join(dir, 'security-quick-unlock.json')
    let clock = 1_000_000
    const prefs = Preferences.default()
    const verifyWalletPassword = vi.fn(async (_walletId: string, pw: string) => pw === 'master-secret')
    const osAuth: OsAuthAdapter = {
      getStatus: () => options?.osAvailable === false
        ? { available: false, provider: null }
        : { available: true, provider: 'Windows Hello' },
      isEncryptionAvailable: () => options?.osAvailable !== false,
      encryptString: (text) => `enc:${Buffer.from(text, 'utf-8').toString('base64')}`,
      decryptString: (blob) => Buffer.from(blob.replace(/^enc:/, ''), 'base64').toString('utf-8'),
      promptUser: vi.fn(async () => ({ ok: true })),
    }
    const service = new SecurityService(
      prefs,
      { verifyWalletPassword } as never,
      { storePath, osAuth, now: () => clock },
    )
    return {
      service,
      prefs,
      storePath,
      osAuth,
      verifyWalletPassword,
      advanceMs: (ms: number) => { clock += ms },
    }
  }

  it('enrolls and verifies PIN without persisting raw password or PIN, and wipes after repeated failures', async () => {
    const { service, storePath, advanceMs } = await setup()
    expect((await service.enrollQuickUnlock({ walletId: 'w1', password: 'wrong', mode: 'pin', pin: '135790' })).ok).toBe(false)

    expect((await service.enrollQuickUnlock({ walletId: 'w1', password: 'master-secret', mode: 'pin', pin: '135790' })).ok).toBe(true)
    const rawStore = await readFile(storePath, 'utf-8')
    expect(rawStore).not.toContain('master-secret')
    expect(rawStore).not.toContain('135790')

    service.clearUnlockSession('w1')
    expect((await service.getSecuritySettings('w1')).sessionActive).toBe(false)

    expect((await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'pin', pin: '135790' })).ok).toBe(true)
    expect((await service.getSecuritySettings('w1')).sessionActive).toBe(true)

    for (let i = 0; i < 4; i++) {
      const res = await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'pin', pin: '000000' })
      expect(res.ok).toBe(false)
      expect(res.waitSecs).toBeUndefined()
    }
    const lockout1 = await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'pin', pin: '000000' })
    expect(lockout1.waitSecs).toBe(30)

    advanceMs(31_000)
    const lockout2 = await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'pin', pin: '000000' })
    expect(lockout2.waitSecs).toBe(120)

    advanceMs(121_000)
    const wiped = await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'pin', pin: '000000' })
    expect(wiped.wiped).toBe(true)
    expect((await service.getSecuritySettings('w1')).pinEnrolled).toBe(false)
  })

  it('tracks session spending limit, always blocks secret reveals, and wipes sessions on sleep/shutdown', async () => {
    const { service } = await setup()
    await service.setSecuritySettings({ spendingLimitDuffs: 100_000_000n, lockOnSleep: true }, 'w1')
    service.openSession('w1')

    expect(service.checkSessionSpendAuthorization('w1', 1n, 'secretReveal').reason).toBe('secretRevealAlwaysRequiresPassword')
    expect(service.checkSessionSpendAuthorization('w1', 60_000_000n, 'spend', true).authorized).toBe(true)
    expect(service.checkSessionSpendAuthorization('w1', 50_000_000n, 'spend', true).reason).toBe('limitExceeded')

    const onSystemLock = vi.fn()
    service.onSystemLock = onSystemLock
    service.handleSystemPowerEvent('suspend')
    expect(onSystemLock).toHaveBeenCalledWith('suspend')
    expect((await service.getSecuritySettings('w1')).sessionActive).toBe(false)

    service.openSession('w1')
    service.shutdown()
    expect((await service.getSecuritySettings('w1')).sessionActive).toBe(false)
  })

  it('enrolls and unlocks with OS quick auth using encrypted proof', async () => {
    const { service, storePath } = await setup()
    expect((await service.enrollQuickUnlock({ walletId: 'w1', password: 'master-secret', mode: 'os' })).ok).toBe(true)
    const rawStore = await readFile(storePath, 'utf-8')
    expect(rawStore).not.toContain('master-secret')

    service.clearUnlockSession('w1')
    expect((await service.unlockWithQuickAuth({ walletId: 'w1', mode: 'os' })).ok).toBe(true)
    expect((await service.getSecuritySettings('w1')).sessionActive).toBe(true)
  })
})
