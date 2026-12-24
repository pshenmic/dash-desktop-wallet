import { describe, expect, it } from 'vitest'
import type { IdentityKeyDto } from '../../src/renderer/src/api/types'
import { DASHPAY_CONTRACT_ID, DASHPAY_KEY_BOUNDS } from '../../src/renderer/src/constants/dashPay'
import { MASTER_KEY_REQUEST } from '../../src/renderer/src/constants/identityKeys'
import { IdentityKeyAction, IdentityKeyDashPayImpact } from '../../src/renderer/src/enums/IdentityKeys'
import { disableKeyDashPayImpact, identityKeyAction, identityKeyUpdate } from '../../src/renderer/src/utils/identityKeyActions'
import { identityKeyLabel } from '../../src/renderer/src/utils/identityKeyRequests'

const CUSTOM_CONTRACT_ID = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'
const NOW = 1_750_000_000_000
const DISABLED_AT = 1_700_000_000_000

function key(keyId: number, purpose: string, securityLevel: string, overrides: Partial<IdentityKeyDto> = {}): IdentityKeyDto {
  return { keyId, purpose, securityLevel, keyType: 'ECDSA_SECP256K1', data: '', readOnly: false, disabledAt: null, contractBounds: null, ...overrides }
}

const DASHPAY_READY = [
  key(0, 'AUTHENTICATION', 'MASTER'),
  key(1, 'AUTHENTICATION', 'HIGH'),
  key(2, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS }),
  key(3, 'DECRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS }),
]

describe('identityKeyAction', () => {
  it('replaces a master key and disables any other active key', () => {
    expect(identityKeyAction(key(0, 'AUTHENTICATION', 'MASTER'))).toBe(IdentityKeyAction.ReplaceMaster)
    expect(identityKeyAction(key(1, 'TRANSFER', 'CRITICAL'))).toBe(IdentityKeyAction.Disable)
  })

  it('offers nothing for a disabled or read-only key, which Platform would refuse', () => {
    expect(identityKeyAction(key(1, 'AUTHENTICATION', 'HIGH', { disabledAt: DISABLED_AT }))).toBeNull()
    expect(identityKeyAction(key(1, 'AUTHENTICATION', 'HIGH', { readOnly: true }))).toBeNull()
  })
})

describe('identityKeyUpdate', () => {
  it('disables a plain key on its own', () => {
    expect(identityKeyUpdate(4, IdentityKeyAction.Disable)).toEqual({ add: [], disable: [4] })
  })

  it('swaps a master key one for one in the same update', () => {
    expect(identityKeyUpdate(0, IdentityKeyAction.ReplaceMaster)).toEqual({ add: [MASTER_KEY_REQUEST], disable: [0] })
  })
})

describe('disableKeyDashPayImpact', () => {
  const spare = key(4, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS })

  it('says DashPay stops when the key is the last one of a kind it needs', () => {
    expect(disableKeyDashPayImpact(DASHPAY_READY, DASHPAY_READY[2], NOW)).toBe(IdentityKeyDashPayImpact.StopsDashPay)
  })

  it('still warns about contact requests encrypted to a key that has a spare', () => {
    expect(disableKeyDashPayImpact([...DASHPAY_READY, spare], DASHPAY_READY[2], NOW)).toBe(IdentityKeyDashPayImpact.ContactRequests)
  })

  it('stays quiet for a key no contact request can be encrypted to', () => {
    const bls = key(5, 'DECRYPTION', 'MEDIUM', { keyType: 'BLS12_381' })
    expect(disableKeyDashPayImpact([...DASHPAY_READY, bls], bls, NOW)).toBeNull()
  })

  it('returns null for an expired or disabled target key', () => {
    const expiredAtBoundary = key(5, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS, expiresAt: NOW })
    const expiredPast = key(6, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS, expiresAt: NOW - 1 })
    const disabled = key(7, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS, disabledAt: DISABLED_AT })
    expect(disableKeyDashPayImpact([...DASHPAY_READY, expiredAtBoundary], expiredAtBoundary, NOW)).toBeNull()
    expect(disableKeyDashPayImpact([...DASHPAY_READY, expiredPast], expiredPast, NOW)).toBeNull()
    expect(disableKeyDashPayImpact([...DASHPAY_READY, disabled], disabled, NOW)).toBeNull()
  })

  it('returns null for keys bound to a foreign contract or non-contactRequest document type', () => {
    const foreignBound = key(5, 'ENCRYPTION', 'MEDIUM', { contractBounds: { contractId: CUSTOM_CONTRACT_ID, documentType: null } })
    const foreignDocBound = key(6, 'DECRYPTION', 'MEDIUM', { contractBounds: { contractId: CUSTOM_CONTRACT_ID, documentType: 'contactRequest' } })
    const dashPayProfile = key(7, 'ENCRYPTION', 'MEDIUM', { contractBounds: { contractId: DASHPAY_CONTRACT_ID, documentType: 'profile' } })
    expect(disableKeyDashPayImpact([...DASHPAY_READY, foreignBound], foreignBound, NOW)).toBeNull()
    expect(disableKeyDashPayImpact([...DASHPAY_READY, foreignDocBound], foreignDocBound, NOW)).toBeNull()
    expect(disableKeyDashPayImpact([...DASHPAY_READY, dashPayProfile], dashPayProfile, NOW)).toBeNull()
  })

  it('returns StopsDashPay when disabling the only unexpired DashPay key while a sibling is expired', () => {
    const expiredSibling = key(5, 'ENCRYPTION', 'MEDIUM', { contractBounds: DASHPAY_KEY_BOUNDS, expiresAt: NOW - 1 })
    expect(disableKeyDashPayImpact([...DASHPAY_READY, expiredSibling], DASHPAY_READY[2], NOW)).toBe(IdentityKeyDashPayImpact.StopsDashPay)
  })
})

describe('identityKeyLabel', () => {
  it('names a key by its id, purpose and level', () => {
    expect(identityKeyLabel(key(3, 'DECRYPTION', 'MEDIUM'))).toBe('#3 Decryption · Medium')
  })
})
