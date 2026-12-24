import {describe, expect, it} from 'vitest'
import {
  computeAvatarHash,
  computeDHashFromGrid,
  computeDHashFromRgba,
  decodeTipAddressBytes,
  encodeTipAddressBytes,
  hasAnyProfileField,
  isAllowedAvatarMimeType,
  normalizeAvatarUrl,
  validateProfileUpdate,
  validateTipAddress,
} from '../../src/main/src/utils/dashPayProfile'

describe('dashPayProfile utils', () => {
  it('normalizes valid HTTPS avatar URLs and rejects unsafe schemes or private hosts', () => {
    expect(normalizeAvatarUrl(' https://example.com/a.png ')).toBe('https://example.com/a.png')
    expect(() => normalizeAvatarUrl('http://example.com/a.png')).toThrow(/HTTPS/i)
    expect(() => normalizeAvatarUrl('https://localhost/a.png')).toThrow(/not allowed/i)
    expect(() => normalizeAvatarUrl('https://127.0.0.1/a.png')).toThrow(/not allowed/i)
    expect(() => normalizeAvatarUrl('https://192.168.1.5/a.png')).toThrow(/not allowed/i)
    expect(() => normalizeAvatarUrl('https://user:pass@example.com/a.png')).toThrow(/credentials/i)
    expect(() => normalizeAvatarUrl('')).toThrow(/required/i)
  })

  it('validates allowed image MIME types', () => {
    expect(isAllowedAvatarMimeType('image/png')).toBe(true)
    expect(isAllowedAvatarMimeType('image/jpeg; charset=utf-8')).toBe(true)
    expect(isAllowedAvatarMimeType('image/webp')).toBe(true)
    expect(isAllowedAvatarMimeType('image/svg+xml')).toBe(false)
    expect(isAllowedAvatarMimeType('text/html')).toBe(false)
  })

  it('validates and trims profile updates', () => {
    const valid = validateProfileUpdate({
      displayName: '  Alice  ',
      publicMessage: '  Hello Dash  ',
      avatarUrl: 'https://example.com/pic.png',
      avatarHash: 'A'.repeat(64),
      avatarFingerprint: 'F'.repeat(16),
    })
    expect(valid.displayName).toBe('Alice')
    expect(valid.publicMessage).toBe('Hello Dash')
    expect(valid.avatarHash).toBe('a'.repeat(64))
    expect(valid.avatarFingerprint).toBe('f'.repeat(16))

    expect(() => validateProfileUpdate({
      displayName: 'x'.repeat(26),
      publicMessage: null,
      avatarUrl: null,
      avatarHash: null,
      avatarFingerprint: null,
    })).toThrow(/25/)

    expect(() => validateProfileUpdate({
      displayName: null,
      publicMessage: 'x'.repeat(141),
      avatarUrl: null,
      avatarHash: null,
      avatarFingerprint: null,
    })).toThrow(/140/)

    const clearedAvatar = validateProfileUpdate({
      displayName: 'Alice',
      publicMessage: null,
      avatarUrl: null,
      avatarHash: 'a'.repeat(64),
      avatarFingerprint: 'b'.repeat(16),
    })
    expect(clearedAvatar.avatarHash).toBeNull()
    expect(clearedAvatar.avatarFingerprint).toBeNull()
    expect(hasAnyProfileField(clearedAvatar)).toBe(true)
    expect(hasAnyProfileField({displayName: null, publicMessage: null, avatarUrl: null})).toBe(false)
  })

  it('computes deterministic SHA-256 avatar hash and 64-bit dHash fingerprint', () => {
    const hash = computeAvatarHash(new Uint8Array([1, 2, 3]))
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).toBe(computeAvatarHash(new Uint8Array([1, 2, 3])))

    const descending = new Uint8Array(72)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 9; col++) {
        descending[row * 9 + col] = 255 - col * 20
      }
    }
    expect(computeDHashFromGrid(descending)).toBe('ffffffffffffffff')

    const ascending = new Uint8Array(72)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 9; col++) {
        ascending[row * 9 + col] = col * 20
      }
    }
    expect(computeDHashFromGrid(ascending)).toBe('0000000000000000')

    const rgba = new Uint8Array(9 * 8 * 4)
    for (let i = 0; i < 9 * 8; i++) {
      rgba[i * 4] = 100
      rgba[i * 4 + 1] = 100
      rgba[i * 4 + 2] = 100
      rgba[i * 4 + 3] = 255
    }
    expect(computeDHashFromRgba(rgba, 9, 8)).toBe('0000000000000000')
  })

  it('validates and round-trips tip addresses per network', () => {
    const mainnetCore = 'XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwG'
    const testnetCore = 'yNPbcFfabtNmmxDBGzw4w23M6F3T6B5yN2'
    expect(validateTipAddress('core', mainnetCore, 'mainnet')).toBe(mainnetCore)
    expect(() => validateTipAddress('core', testnetCore, 'mainnet')).toThrow(/Invalid/)
    expect(validateTipAddress('core', testnetCore, 'testnet')).toBe(testnetCore)

    const bytes = encodeTipAddressBytes(mainnetCore)
    expect(decodeTipAddressBytes(bytes)).toBe(mainnetCore)
    expect(decodeTipAddressBytes(Array.from(bytes))).toBe(mainnetCore)
    expect(decodeTipAddressBytes(null)).toBeNull()
  })
})
