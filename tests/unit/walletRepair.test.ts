import { describe, expect, it } from 'vitest'
import type { NetworkMasternode } from '../../src/main/src/types/Masternode'
import {
  buildNodeWarnings,
  canAbandonTransaction,
  computeMasternodeCounts,
  estimateDateFromHeight,
  estimateHeightFromDate,
  formatPeerBytes,
  formatPeerDuration,
  highestSeverityWarning,
  isPrereleaseVersion,
  parseBlockHeight,
  rescanProgressFraction,
} from '../../src/main/src/utils/walletRepair'

describe('walletRepair utils', () => {
  it('parses block heights strictly', () => {
    expect(parseBlockHeight('1')).toBe(1)
    expect(parseBlockHeight(' 2150000 ')).toBe(2_150_000)
    expect(parseBlockHeight('0')).toBeNull()
    expect(parseBlockHeight('-10')).toBeNull()
    expect(parseBlockHeight('12.5')).toBeNull()
    expect(parseBlockHeight('abc')).toBeNull()
    expect(parseBlockHeight(String(0xffff_ffff + 1))).toBeNull()
  })

  it('detects prerelease versions', () => {
    expect(isPrereleaseVersion('0.9.1')).toBe(true)
    expect(isPrereleaseVersion('1.0.0-rc.1')).toBe(true)
    expect(isPrereleaseVersion('1.2.3')).toBe(false)
  })

  it('estimates heights from dates conservatively before the tip clock', () => {
    const tip = { height: 2_250_000, time: 1740000000 }
    const date = new Date(1704067200 * 1000)
    const estimated = estimateHeightFromDate(date, 'mainnet', tip)
    expect(estimated).toBeGreaterThanOrEqual(1)
    expect(estimated).toBeLessThan(2_000_000)

    const fallback = estimateHeightFromDate(new Date('2019-06-01T00:00:00Z'), 'mainnet', { height: null, time: null })
    expect(fallback).toBe(1_000_000)

    const backDate = estimateDateFromHeight(1_500_000, 'mainnet', tip)
    expect(backDate).not.toBeNull()
    expect(estimateDateFromHeight(3_000_000, 'mainnet', tip)).toBeNull()
  })

  it('formats peer bytes and durations cleanly', () => {
    expect(formatPeerBytes(null)).toBe('—')
    expect(formatPeerBytes(512)).toBe('512 B')
    expect(formatPeerBytes(2048)).toBe('2.0 KB')
    expect(formatPeerBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatPeerBytes(2 * 1024 * 1024 * 1024)).toBe('2.00 GB')

    expect(formatPeerDuration(null)).toBe('—')
    expect(formatPeerDuration(0)).toBe('0s')
    expect(formatPeerDuration(65)).toBe('1m 5s')
    expect(formatPeerDuration(90061)).toBe('1d 1h 1m 1s')
  })

  it('orders warnings by severity precedence', () => {
    const now = 1_000_000_000
    const warnings = buildNodeWarnings({
      appVersion: '0.1.0-dev',
      connectionType: 'p2p',
      syncPhase: 'syncing-headers',
      syncUpdatedAt: now - 180_000,
      nowMs: now,
      lockPeerCount: 0,
      peerCount: 0,
      platformQuorumCount: 0,
      platformStatus: 'unavailable',
      lastError: null,
    })

    expect(warnings.map(w => w.code)).toEqual([
      'noPeers',
      'syncStalled',
      'platformContextUnavailable',
      'prereleaseBuild',
    ])
    expect(highestSeverityWarning(warnings)?.code).toBe('noPeers')
    expect(highestSeverityWarning([])).toBeNull()
  })

  it('enforces abandon eligibility rules', () => {
    expect(canAbandonTransaction({ blockHeight: 0, instantLocked: false, chainlocked: false, isLocal: true })).toBe(true)
    expect(canAbandonTransaction({ blockHeight: 100, instantLocked: false, chainlocked: false, isLocal: true })).toBe(false)
    expect(canAbandonTransaction({ blockHeight: 0, instantLocked: true, chainlocked: false, isLocal: true })).toBe(false)
    expect(canAbandonTransaction({ blockHeight: 0, instantLocked: false, chainlocked: true, isLocal: true })).toBe(false)
    expect(canAbandonTransaction({ blockHeight: 0, instantLocked: false, chainlocked: false, isLocal: false })).toBe(false)
  })

  it('counts masternodes and evonodes separately', () => {
    const mk = (type: string, status: string): NetworkMasternode => ({
      proTxHash: '0'.repeat(64),
      type,
      status,
      posePenaltyScore: 0,
      collateralTxid: null,
      collateralVout: null,
      collateralAddress: null,
      serviceAddress: null,
      payeeAddress: null,
      ownerAddress: null,
      votingAddress: '',
      operatorPublicKey: '',
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
      lastPaidBlock: null,
      lastPaidTime: null,
      registeredHeight: null,
      isShared: null,
      shares: null,
    })

    expect(computeMasternodeCounts(null)).toBeNull()
    expect(computeMasternodeCounts([
      mk('Regular', 'ENABLED'),
      mk('Regular', 'POSE_BANNED'),
      mk('Evo', 'ENABLED'),
      mk('Evo', 'ENABLED'),
    ])).toEqual({
      masternodes: { total: 2, enabled: 1 },
      evonodes: { total: 2, enabled: 2 },
    })
  })

  it('computes bounded rescan progress fractions', () => {
    expect(rescanProgressFraction({
      walletId: 'w1',
      active: false,
      fromHeight: 100,
      currentHeight: 150,
      targetHeight: 200,
      startedAt: 1,
    })).toBeNull()

    expect(rescanProgressFraction({
      walletId: 'w1',
      active: true,
      fromHeight: 100,
      currentHeight: 150,
      targetHeight: 200,
      startedAt: 1,
    })).toBe(0.5)

    expect(rescanProgressFraction({
      walletId: 'w1',
      active: true,
      fromHeight: 100,
      currentHeight: 250,
      targetHeight: 200,
      startedAt: 1,
    })).toBe(1)
  })
})
