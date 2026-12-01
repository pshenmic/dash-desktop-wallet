import { describe, expect, it } from 'vitest'
import { bech32m, createBase58check } from '@scure/base'
import { sha256 } from '@noble/hashes/sha2.js'
import { matchesAddressQuery } from '../../src/renderer/src/utils/addressSearch'

const base58check = createBase58check(sha256)
const testnetCore = base58check.encode(Uint8Array.from([140, ...Array(20).fill(1)]))
const mainnetCore = base58check.encode(Uint8Array.from([76, ...Array(20).fill(1)]))
const testnetPlatform = bech32m.encode('tdash', bech32m.toWords(Uint8Array.from([0xb0, ...Array(20).fill(2)])))
const shieldedAddress = `utest1${'q'.repeat(65)}`

describe('matchesAddressQuery', () => {
  it('matches everything for empty or whitespace-only queries', () => {
    expect(matchesAddressQuery(testnetCore, null, '')).toBe(true)
    expect(matchesAddressQuery(testnetCore, 'Treasury', '   ')).toBe(true)
  })

  it('matches Core, Platform, and Shielded addresses case-insensitively', () => {
    expect(matchesAddressQuery(testnetCore, null, testnetCore.slice(2, 10).toUpperCase())).toBe(true)
    expect(matchesAddressQuery(testnetPlatform, null, 'tdash1')).toBe(true)
    expect(matchesAddressQuery(shieldedAddress, null, shieldedAddress)).toBe(true)
    expect(matchesAddressQuery(mainnetCore, null, 'missing-address')).toBe(false)
  })

  it('matches trimmed labels case-insensitively and ignores null or blank labels', () => {
    expect(matchesAddressQuery(testnetCore, '  Cold Storage  ', '  storage ')).toBe(true)
    expect(matchesAddressQuery(testnetCore, 'Invoice #42', 'INVOICE')).toBe(true)
    expect(matchesAddressQuery(testnetCore, null, 'treasury')).toBe(false)
    expect(matchesAddressQuery(testnetCore, '   ', '   treasury  ')).toBe(false)
  })
})
