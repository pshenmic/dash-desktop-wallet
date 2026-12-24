import { describe, it, expect } from 'vitest'
import {identityKeysUpdateError, matchIdentityKey} from '../../src/main/src/utils/identityKeys'
import {IdentityKeyDescriptor, DerivedKeyHash, IdentityKeyRequest} from '../../src/main/src/types/IdentityKeys'
import {MAX_KEY_BUDGET_CREDITS} from '../../src/main/src/constants/credits'
function key(keyId: number, purpose: string, publicKeyHashHex: string, securityLevel = 'CRITICAL'): IdentityKeyDescriptor {
  return { keyId, purpose, securityLevel, publicKeyHashHex }
}

function derived(keyIndex: number, publicKeyHashHex: string): DerivedKeyHash {
  return { keyIndex, publicKeyHashHex }
}

describe('matchIdentityKey', () => {
  it('matches a transfer key by public key hash', () => {
    const result = matchIdentityKey(
      [key(0, 'AUTHENTICATION', 'aa'), key(3, 'TRANSFER', 'bb')],
      [derived(0, 'aa'), derived(3, 'bb')],
      'TRANSFER',
    )
    expect(result).toEqual({ keyId: 3, keyIndex: 3 })
  })

  it('ignores non-transfer keys even when their hashes are derivable', () => {
    expect(matchIdentityKey([key(0, 'AUTHENTICATION', 'aa')], [derived(0, 'aa')], 'TRANSFER')).toBeNull()
  })

  it('returns null when no derived hash matches', () => {
    expect(matchIdentityKey([key(3, 'TRANSFER', 'bb')], [derived(0, 'aa')], 'TRANSFER')).toBeNull()
  })

  it('prefers the lowest transfer keyId when several match', () => {
    const result = matchIdentityKey(
      [key(5, 'TRANSFER', 'cc'), key(3, 'TRANSFER', 'bb')],
      [derived(1, 'bb'), derived(2, 'cc')],
      'TRANSFER',
    )
    expect(result).toEqual({ keyId: 3, keyIndex: 1 })
  })

  it('matches the wanted purpose and security level when asked for one', () => {
    const result = matchIdentityKey(
      [key(0, 'AUTHENTICATION', 'aa', 'MASTER'), key(1, 'AUTHENTICATION', 'bb'), key(2, 'AUTHENTICATION', 'cc', 'HIGH')],
      [derived(0, 'aa'), derived(1, 'bb'), derived(2, 'cc')],
      'AUTHENTICATION',
      'HIGH',
    )
    expect(result).toEqual({ keyId: 2, keyIndex: 2 })
  })

  it('matches hashes case-insensitively', () => {
    const result = matchIdentityKey([key(3, 'transfer', 'AB12')], [derived(0, 'ab12')], 'TRANSFER')
    expect(result).toEqual({ keyId: 3, keyIndex: 0 })
  })
})

const NOW = 1_700_000_000_000
const AUTH: IdentityKeyRequest = {purpose: 'AUTHENTICATION', securityLevel: 'HIGH', contractBounds: null}

function updateError(key: IdentityKeyRequest): string | null {
  return identityKeysUpdateError({add: [key], disable: []}, [], NOW)
}

describe('identityKeysUpdateError limits', () => {
  it('accepts a budget or a future expiry on an authentication key below MASTER', () => {
    expect(updateError({...AUTH, totalBudget: 1n})).toBeNull()
    expect(updateError({...AUTH, expiresAt: NOW + 1})).toBeNull()
    expect(updateError({...AUTH, totalBudget: MAX_KEY_BUDGET_CREDITS, expiresAt: NOW + 1})).toBeNull()
  })

  it('refuses limits on any other purpose or on MASTER', () => {
    expect(updateError({...AUTH, purpose: 'ENCRYPTION', securityLevel: 'MEDIUM', totalBudget: 1n}))
      .toMatch(/authentication key below MASTER/)
    expect(updateError({...AUTH, purpose: 'TRANSFER', securityLevel: 'CRITICAL', expiresAt: NOW + 1}))
      .toMatch(/authentication key below MASTER/)
    expect(updateError({...AUTH, securityLevel: 'MASTER', totalBudget: 1n}))
      .toMatch(/authentication key below MASTER/)
  })

  it('refuses a zero, negative or oversized budget', () => {
    expect(updateError({...AUTH, totalBudget: 0n})).toMatch(/budget/)
    expect(updateError({...AUTH, totalBudget: -1n})).toMatch(/budget/)
    expect(updateError({...AUTH, totalBudget: MAX_KEY_BUDGET_CREDITS + 1n})).toMatch(/budget/)
  })

  it('refuses an expiry that is now or past', () => {
    expect(updateError({...AUTH, expiresAt: NOW})).toMatch(/expiry/)
    expect(updateError({...AUTH, expiresAt: NOW - 1})).toMatch(/expiry/)
  })
})
